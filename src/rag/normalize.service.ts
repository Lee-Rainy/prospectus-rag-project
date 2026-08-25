import { Injectable, Logger } from '@nestjs/common';
import { NormalizeOptions, QualityCheckResult } from './normalize.types';
import { Document } from '@langchain/core/documents';

@Injectable()
export class NormalizeService {
  private readonly logger = new Logger(NormalizeService.name);

  normalizeDocument(
    document: Document,
    options: NormalizeOptions = {},
  ): Document {
    const {
      removeExtraSpaces = true,
      collapseNewlines = true,
      removeControlCharacters = true,
    } = options;

    let text = document.pageContent;
    // 1. 统一换行符
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    // 2. 删除控制字符
    if (removeControlCharacters)
      text = text.replace(
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
        '',
      );
    // 3. 清理 Unicode 空格 & 清理行首行尾空格 & 清理连续空格
    if (removeExtraSpaces) {
      text = text.replace(/\u00A0/g, ' ');
      text = text
        .split('\n')
        .map((line) => line.trim())
        .join('\n');
      text = text.replace(/[ \t]+/g, ' ');
    }

    // 4. 压缩连续换行
    if (collapseNewlines) text = text.replace(/\n{3,}/g, '\n\n');

    text = text.trim();

    return new Document({
      pageContent: text,
      metadata: {
        ...document.metadata,
        normalized: true,
      },
    });
  }

  normalizeDocuments(
    documents: Document[],
    options?: NormalizeOptions,
  ): Document[] {
    return documents.map((document) =>
      this.normalizeDocument(document, options),
    );
  }

  private calculateValidCharRatio(text: string): number {
    if (!text.length) {
      return 0;
    }

    /**
     * 中文：\u4e00-\u9fff
     *
     * 英文：a-zA-Z
     *
     * 数字：0-9
     *
     * 常见标点：，。！？：；（）()[]【】《》""''、,.!?;:
     */

    const validChars = text.match(
      /[\u4e00-\u9fffA-Za-z0-9，。！？：；（）()\[\]【】《》“”‘’、,.!?;:\s|-]/g,
    );

    if (!validChars) {
      return 0;
    }

    return validChars.length / text.length;
  }

  private calculateRepeatedCharRatio(text: string): number {
    const cleanText = text.replace(/\s/g, '');

    if (!cleanText.length) {
      return 0;
    }

    const counter = new Map<string, number>();

    for (const char of cleanText) {
      counter.set(char, (counter.get(char) || 0) + 1);
    }

    const maxCount = Math.max(...counter.values());

    return maxCount / cleanText.length;
  }

  /**
   * ----------------------------------------
   * Quality Check
   * ----------------------------------------
   *
   * 判断一段文本是否适合进入 RAG。
   */
  qualityCheck(document: Document): QualityCheckResult {
    const text = document.pageContent;
    const originalLength = text.length;
    const reasons: string[] = [];

    // 空文本检查
    if (!text || !text.trim()) {
      return {
        valid: false,
        originalLength,
        normalizedLength: 0,
        score: 0,
        reasons: ['文本为空'],
      };
    }

    // 最小长度检查
    if (text.trim().length < 10) {
      reasons.push('文本长度过短');
    }

    // 检查有效字符比例
    const validCharRatio = this.calculateValidCharRatio(text);

    if (validCharRatio < 0.3) {
      reasons.push('有效字符比例过低，可能存在乱码');
    }

    // 检查重复字符

    const repeatedRatio = this.calculateRepeatedCharRatio(text);

    if (repeatedRatio > 0.8) {
      reasons.push('重复字符比例过高');
    }

    // 计算最终 Score
    let score = 1;

    if (text.trim().length < 10) score -= 0.3;
    if (validCharRatio < 0.5) score -= 0.3;
    if (repeatedRatio > 0.5) score -= 0.3;

    score = Math.max(0, score);

    // 最终判断 score >= 0.5 可以进入 RAG
    const valid = score >= 0.5 && reasons.length === 0;

    return {
      valid,
      originalLength,
      normalizedLength: text.length,
      score,
      reasons,
    };
  }
}
