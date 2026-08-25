import { Document } from '@langchain/core/documents';

/**
 * Parser 支持的文件类型
 */
export enum ParserFileType {
  PDF = 'pdf',
  TXT = 'txt',
  MARKDOWN = 'markdown',
  DOCX = 'docx',
  CSV = 'csv',
  JSON = 'json',
}

/**
 * Parser 返回结果
 *
 * 一个文件最终可能对应多个 Document。
 *
 * 例如：
 *
 * 一个 10 页 PDF
 *
 * PDF
 *   ↓
 * Document[]
 *
 * [
 *   Document(page 1),
 *   Document(page 2),
 *   ...
 * ]
 */
/**
 * Parser 输入：文件已由 FileStorageService 落盘，这里只关心路径与元信息。
 */
export interface ParseInput {
  /**
   * 本地文件路径
   */
  filePath: string;

  /**
   * 原始文件名（用于类型兜底判断与 metadata.source）
   */
  originalname: string;

  /**
   * MIME 类型
   */
  mimetype: string;

  /**
   * 文件大小（字节）
   */
  size: number;
}

export interface ParserResult {
  documents: Document[];

  /**
   * 文件类型
   */
  fileType: ParserFileType;

  /**
   * 原始文件名
   */
  filename: string;

  /**
   * MIME 类型
   */
  mimetype: string;

  /**
   * 文件大小
   */
  size: number;
}
