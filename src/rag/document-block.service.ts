import { Injectable, Logger } from '@nestjs/common';
import { Document } from '@langchain/core/documents';
import { ChunkType } from './chunk.types';
import { DocumentBlock } from './document-block.types';

@Injectable()
export class DocumentBlockService {
  private readonly logger = new Logger(DocumentBlockService.name);

  /**
   * 将解析出的 Document[] 识别为带类型标签的 DocumentBlock[]。
   *
   * 识别规则（招标文档，无代码块）：
   * - HTML 表格          → TABLE（原样保留）
   * - Markdown 表格      → TABLE（原样保留）
   * - 空格/制表符对齐表格 → TABLE（转换为 Markdown，便于 TableChunker 按行切分）
   * - 其余               → TEXT
   *
   * 空文档会被过滤掉。
   */
  toBlocks(documents: Document[]): DocumentBlock[] {
    const blocks: DocumentBlock[] = [];

    for (const document of documents) {
      const content = document.pageContent ?? '';

      if (!content.trim()) {
        continue;
      }

      const metadata = document.metadata;

      // 信任 Parser 给出的类型标记（精确提取结果），启发式检测作为兜底
      if (metadata?.type === ChunkType.TABLE) {
        blocks.push({ content, type: ChunkType.TABLE, metadata });
        continue;
      }

      if (metadata?.type === ChunkType.TEXT) {
        blocks.push({ content, type: ChunkType.TEXT, metadata });
        continue;
      }

      if (this.isHtmlTable(content)) {
        blocks.push({ content, type: ChunkType.TABLE, metadata });
        continue;
      }

      const lines = content.split('\n');

      if (this.isMarkdownTable(lines)) {
        blocks.push({ content, type: ChunkType.TABLE, metadata });
        continue;
      }

      const markdown = this.toMarkdownTable(lines);

      if (markdown) {
        this.logger.log(
          `识别到对齐表格（转为 Markdown），来源: ${metadata.source ?? ''}`,
        );
        blocks.push({ content: markdown, type: ChunkType.TABLE, metadata });
        continue;
      }

      blocks.push({ content, type: ChunkType.TEXT, metadata });
    }

    return blocks;
  }

  private isHtmlTable(content: string): boolean {
    return /<table[\s>]/i.test(content);
  }

  private isMarkdownTable(lines: string[]): boolean {
    const rows = lines.map((line) => line.trim()).filter(Boolean);
    const hasSeparator = rows.some(
      (line) => line.includes('-') && /^\|[\s:|-]+\|$/.test(line),
    );
    const tableRows = rows.filter(
      (line) => line.startsWith('|') && line.endsWith('|'),
    );

    return tableRows.length >= 2 && hasSeparator;
  }

  /**
   * 检测「空格/制表符对齐」的纯文本表格（PDF 提取后常见形态），
   * 若识别成功则转换为 Markdown 表格，否则返回 null。
   */
  private toMarkdownTable(lines: string[]): string | null {
    const rows = lines.map((line) => line.trim()).filter(Boolean);

    if (rows.length < 3) {
      return null;
    }

    // 用制表符或 ≥2 个连续空白切分字段
    const splitRows = rows.map((line) =>
      line
        .split(/\t|\s{2,}/)
        .map((field) => field.trim())
        .filter(Boolean),
    );

    // 取字段数的众数作为列数
    const counter = new Map<number, number>();
    for (const fields of splitRows) {
      counter.set(fields.length, (counter.get(fields.length) || 0) + 1);
    }

    let colCount = 0;
    let maxFreq = 0;
    for (const [count, freq] of counter) {
      if (freq > maxFreq) {
        maxFreq = freq;
        colCount = count;
      }
    }

    if (colCount < 2) {
      return null;
    }

    // 绝大多数行的列数一致，才认为是规整表格
    const aligned = splitRows.filter((fields) => fields.length === colCount);

    if (aligned.length < 2 || aligned.length / rows.length < 0.7) {
      return null;
    }

    // 至少一行包含数字，降低对普通正文的误判
    if (!rows.some((row) => /\d/.test(row))) {
      return null;
    }

    const mdRows = aligned.map((fields) => `| ${fields.join(' | ')} |`);
    const separator = `| ${Array(colCount).fill('---').join(' | ')} |`;

    return [mdRows[0], separator, ...mdRows.slice(1)].join('\n');
  }
}
