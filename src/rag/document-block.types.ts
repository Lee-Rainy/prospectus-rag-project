import { ChunkType } from './chunk.types';

/**
 * 一个被识别并打好类型标签的文档内容块
 *
 * 在 Chunk 之前由 DocumentBlockService 生成，
 * 供 ChunkService 按类型分发到 Table / Semantic chunker。
 *
 * 业务仅涉及招标文档，块类型只有 Text 与 Table 两种（无 Code）。
 */
export interface DocumentBlock {
  /**
   * 块正文
   */
  content: string;

  /**
   * 块类型（复用 ChunkType：TEXT / TABLE）
   */
  type: ChunkType;

  /**
   * 来源 Document 的 metadata（source / fileType / page ...）
   */
  metadata: Record<string, any>;
}
