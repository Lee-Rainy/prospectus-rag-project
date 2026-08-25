import { Injectable, Logger } from '@nestjs/common';
import { SemanticChunker, TableChunker } from '@chonkiejs/core';
import {
  ChunkDocumentsOptions,
  ChunkResult,
  ChunkType,
  SemanticChunkOptions,
  TableChunkOptions,
} from './chunk.types';
import { EmbeddingService } from './embedding.service';
import { DocumentBlock } from './document-block.types';

/**
 * 默认句子切分分隔符
 *
 * 同时支持中文标点（无空格）与英文标点（带空格）。
 */
const DEFAULT_DELIMITERS = ['。', '！', '？', '! ', '? ', '. ', '\n'];

@Injectable()
export class ChunkService {
  private readonly logger = new Logger(ChunkService.name);

  constructor(private readonly embeddingService: EmbeddingService) {}

  async semanticChunker(
    text: string,
    options: SemanticChunkOptions = {},
  ): Promise<ChunkResult[]> {
    if (!text?.trim()) {
      return [];
    }

    const chunker = await SemanticChunker.create({
      embeddings: (texts: string[]) =>
        this.embeddingService.embedDocuments(texts),
      threshold: options.threshold ?? 0.8,
      chunkSize: options.chunkSize ?? 2048,
      similarityWindow: options.similarityWindow ?? 3,
      minSentencesPerChunk: options.minSentencesPerChunk ?? 1,
      minCharactersPerSentence: options.minCharactersPerSentence ?? 24,
      skipWindow: options.skipWindow ?? 0,
      delimiters: options.delimiters ?? DEFAULT_DELIMITERS,
    });

    this.logger.debug(`开始 Semantic Chunking，文本长度: ${text.length}`);
    const chunks = await chunker.chunk(text);
    this.logger.debug(`Semantic Chunking 完成，Chunk 数量: ${chunks.length}`);

    return chunks.map((chunk, index) => {
      return {
        content: chunk.text,
        type: ChunkType.TEXT,
        tokenCount: chunk.tokenCount,
        metadata: {
          chunkIndex: index,
          chunker: 'chonkie-semantic',
        },
      };
    });
  }

  async tableChunker(
    table: string,
    options: TableChunkOptions = {},
  ): Promise<ChunkResult[]> {
    if (!table?.trim()) {
      return [];
    }

    const chunker = await TableChunker.create({
      tokenizer: options.tokenizer ?? 'row',
      chunkSize: options.chunkSize ?? 10,
    });

    this.logger.debug(`开始 Table Chunking，表格长度: ${table.length}`);
    const chunks = chunker.chunk(table);
    this.logger.debug(`Table Chunking 完成，Chunk 数量: ${chunks.length}`);

    return chunks.map((chunk, index) => {
      return {
        content: chunk.text,
        type: ChunkType.TABLE,
        tokenCount: chunk.tokenCount,
        metadata: {
          chunkIndex: index,
          chunker: 'chonkie-table',
        },
      };
    });
  }

  /**
   * 将一批已分类的 DocumentBlock 切分为统一的 ChunkResult[]。
   *
   * 块类型由 DocumentBlockService 在 Chunk 之前识别完成，
   * 这里直接按 block.type 分发：
   * - TABLE → tableChunker
   * - TEXT  → semanticChunker
   *
   * 同时将来源 Document 的 metadata（source / fileType / page ...）
   * 合并到每个 chunk，便于后续入库与检索溯源。
   */
  async chunkDocuments(
    blocks: DocumentBlock[],
    options: ChunkDocumentsOptions = {},
  ): Promise<ChunkResult[]> {
    const results: ChunkResult[] = [];
    let globalIndex = 0;

    for (const block of blocks) {
      const content = block.content ?? '';

      if (!content.trim()) {
        continue;
      }

      const isTable = block.type === ChunkType.TABLE;

      const chunks = isTable
        ? await this.tableChunker(content, options.table)
        : await this.semanticChunker(content, options.text);

      for (const chunk of chunks) {
        results.push({
          content: chunk.content,
          type: block.type,
          tokenCount: chunk.tokenCount,
          metadata: {
            ...block.metadata,
            ...chunk.metadata,
            // 用全局序号覆盖局部序号
            chunkIndex: globalIndex,
          },
        });

        globalIndex++;
      }
    }

    return results;
  }
}
