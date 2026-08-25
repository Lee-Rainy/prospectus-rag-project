import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Document } from '@langchain/core/documents';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '../db/db.module';
import type { Database } from '../db/db.module';
import { documents } from '../db/schema/document.schema';
import { ChunkService } from './chunk.service';
import { DocumentBlockService } from './document-block.service';
import { DocumentBlock } from './document-block.types';
import { NormalizeService } from './normalize.service';
import { QualityCheckResult } from './normalize.types';
import { ParserService } from './parser.service';
import { INGESTION_QUEUE } from './rag.constants';
import { VectorStoreService } from './vector-store.service';

export interface IngestionJobData {
  documentId: string;
  filePath: string;
  contentHash: string;
  source: string;
}

@Injectable()
@Processor(INGESTION_QUEUE)
export class IngestionProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestionProcessor.name);
  constructor(
    private readonly parserService: ParserService,
    private readonly documentBlockService: DocumentBlockService,
    private readonly normalizeService: NormalizeService,
    private readonly chunkService: ChunkService,
    private readonly vectorStore: VectorStoreService,
    @Inject(DRIZZLE) private readonly db: Database,
  ) {
    super();
  }

  async process(job: Job<IngestionJobData>): Promise<{ chunkCount: number }> {
    const { documentId } = job.data;
    const document = await this.db.query.documents.findFirst({
      where: eq(documents.id, documentId),
    });
    if (!document) throw new Error(`Document 不存在: ${documentId}`);

    await this.db
      .update(documents)
      .set({ status: 'PROCESSING', errorMessage: null })
      .where(eq(documents.id, documentId));
    try {
      const result = await this.parserService.parse({
        filePath: document.filePath,
        originalname: document.source,
        mimetype: document.mimeType,
        size: document.fileSize,
      });
      const blocks = this.documentBlockService.toBlocks(result.documents);
      if (!blocks.length) throw new Error('文件没有识别出有效内容块');
      const processed = this.processBlocks(blocks);
      if (!processed.blocks.length) throw new Error('文件没有提取出有效文本');
      const chunks = await this.chunkService.chunkDocuments(processed.blocks);
      if (!chunks.length) throw new Error('文件切分后没有产生有效 chunk');

      await this.vectorStore.indexDocument(documentId, document.source, chunks);
      await this.db
        .update(documents)
        .set({
          status: 'COMPLETED',
          processedAt: new Date(),
          errorMessage: null,
        })
        .where(eq(documents.id, documentId));
      this.logger.log(
        `文档处理完成: ${document.source} (${chunks.length} chunks)`,
      );
      return { chunkCount: chunks.length };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.db
        .update(documents)
        .set({ status: 'FAILED', errorMessage: message })
        .where(eq(documents.id, documentId));
      this.logger.error(`文档处理失败: ${document.source}: ${message}`);
      throw error;
    }
  }

  private processBlocks(blocks: DocumentBlock[]): {
    blocks: DocumentBlock[];
    rejected: Array<{ document: Document; quality: QualityCheckResult }>;
  } {
    const accepted: DocumentBlock[] = [];
    const rejected: Array<{ document: Document; quality: QualityCheckResult }> =
      [];
    for (const block of blocks) {
      const document = new Document({
        pageContent: block.content,
        metadata: block.metadata,
      });
      const normalized = this.normalizeService.normalizeDocument(document);
      const quality = this.normalizeService.qualityCheck(normalized);
      if (quality.valid)
        accepted.push({ ...block, content: normalized.pageContent });
      else rejected.push({ document, quality });
    }
    return { blocks: accepted, rejected };
  }
}
