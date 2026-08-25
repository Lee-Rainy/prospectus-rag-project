import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { and, desc, eq, sql } from 'drizzle-orm';
import { Queue } from 'bullmq';
import { DRIZZLE } from '../db/db.module';
import type { Database } from '../db/db.module';
import { documents, StoredDocument } from '../db/schema/document.schema';
import { FileStorageService } from './file-storage.service';
import { INGESTION_QUEUE } from './rag.constants';

export interface EnqueueResult {
  jobId: string;
  documentId: string;
  contentHash: string;
  status: 'PENDING' | 'SKIPPED' | 'QUEUED';
}

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly fileStorage: FileStorageService,
    @Inject(DRIZZLE) private readonly db: Database,
    @InjectQueue(INGESTION_QUEUE) private readonly queue: Queue,
  ) {}

  async enqueue(file: Express.Multer.File): Promise<EnqueueResult> {
    if (!file) throw new Error('没有检测到上传文件');

    const stored = await this.fileStorage.save(file);
    const source = file.originalname;
    const contentHash = stored.contentHash;
    const existing = await this.findBySourceAndHash(source, contentHash);

    if (existing) return this.handleExisting(existing);

    const document = await this.db.transaction(async (tx) => {
      // Serialize version allocation per source while allowing different files in parallel.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${source}))`);

      const concurrent = await tx.query.documents.findFirst({
        where: and(
          eq(documents.source, source),
          eq(documents.contentHash, contentHash),
        ),
      });
      if (concurrent) return concurrent;

      const latest = await tx.query.documents.findFirst({
        columns: { version: true },
        where: eq(documents.source, source),
        orderBy: [desc(documents.version)],
      });
      const [created] = await tx
        .insert(documents)
        .values({
          source,
          contentHash,
          filePath: stored.filePath,
          mimeType: file.mimetype || 'application/octet-stream',
          fileSize: stored.size,
          version: (latest?.version ?? 0) + 1,
          status: 'PENDING',
        })
        .returning();
      return created;
    });

    if (document.status !== 'PENDING') return this.handleExisting(document);
    return this.enqueueDocument(document);
  }

  private async findBySourceAndHash(source: string, contentHash: string) {
    return this.db.query.documents.findFirst({
      where: and(
        eq(documents.source, source),
        eq(documents.contentHash, contentHash),
      ),
    });
  }

  private async handleExisting(
    existing: StoredDocument,
  ): Promise<EnqueueResult> {
    if (existing.status === 'COMPLETED')
      return this.result(existing, 'SKIPPED');
    if (existing.status === 'PENDING' || existing.status === 'PROCESSING') {
      return this.result(existing, 'QUEUED');
    }

    const [updated] = await this.db
      .update(documents)
      .set({
        status: 'PENDING',
        errorMessage: null,
        processedAt: null,
      })
      .where(eq(documents.id, existing.id))
      .returning();
    return this.enqueueDocument(updated);
  }

  private async enqueueDocument(
    document: StoredDocument,
  ): Promise<EnqueueResult> {
    const job = await this.queue.add(
      INGESTION_QUEUE,
      {
        documentId: document.id,
        filePath: document.filePath,
        contentHash: document.contentHash,
        source: document.source,
      },
      { jobId: document.id },
    );
    this.logger.log(
      `文档已入队: ${document.source} (version ${document.version})`,
    );
    return { ...this.result(document, 'PENDING'), jobId: String(job.id) };
  }

  private result(
    document: StoredDocument,
    status: EnqueueResult['status'],
  ): EnqueueResult {
    return {
      jobId: document.id,
      documentId: document.id,
      contentHash: document.contentHash,
      status,
    };
  }
}
