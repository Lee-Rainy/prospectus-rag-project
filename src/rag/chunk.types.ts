/**
 * Chunk 类型
 */
export enum ChunkType {
  TEXT = 'text',
  TABLE = 'table',
}

/**
 * Chonkie Chunk 转换后的统一结构
 */
export interface ChunkResult {
  /**
   * Chunk 正文
   */
  content: string;

  /**
   * Chunk 类型
   */
  type: ChunkType;

  /**
   * Token 数量
   */
  tokenCount?: number;

  /**
   * Chunk metadata
   *
   * 由来源 Document 的 metadata（source / fileType / page ...）
   * 与 chunk 自身信息（chunker / isTable / chunkIndex）合并而成，
   * 便于后续入库与检索溯源。
   */
  metadata: Record<string, any>;
}

/**
 * Semantic Chunk 配置
 */
export interface SemanticChunkOptions {
  /**
   * 最大 token 数
   *
   * 注意：
   * 这不是“硬切”。
   *
   * SemanticChunker 还是会优先根据语义边界进行切分。
   */
  chunkSize?: number;

  /**
   * 语义相似度阈值
   *
   * 越低：
   * 越容易合并
   *
   * 越高：
   * 越容易切分
   */
  threshold?: number;

  /**
   * Semantic similarity window
   */
  similarityWindow?: number;

  /**
   * 一个 Chunk 至少包含多少句话
   */
  minSentencesPerChunk?: number;

  /**
   * 句子最短字符数
   *
   * 短于该值的句子会与相邻句合并，避免产生碎片 chunk。
   */
  minCharactersPerSentence?: number;

  /**
   * Skip window
   */
  skipWindow?: number;

  /**
   * 句子切分分隔符
   *
   * 默认同时支持中英文标点：
   * ['。', '！', '？', '! ', '? ', '. ', '\n']
   */
  delimiters?: string | string[];
}

/**
 * Table Chunk 配置
 */
export interface TableChunkOptions {
  /**
   * row：
   * 按表格行切
   *
   * 也可以使用 token tokenizer
   */
  tokenizer?: 'row' | string;

  /**
   * row 模式下：
   * 一个 chunk 最大包含多少数据行
   */
  chunkSize?: number;
}

/**
 * 批量 Document → Chunk 的配置
 */
export interface ChunkDocumentsOptions {
  /**
   * 文本（非表格）chunk 配置
   */
  text?: SemanticChunkOptions;

  /**
   * 表格 chunk 配置
   */
  table?: TableChunkOptions;
}
