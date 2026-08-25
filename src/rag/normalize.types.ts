export interface NormalizeOptions {
  /**
   * 是否删除多余空格
   */
  removeExtraSpaces?: boolean;

  /**
   * 是否压缩连续换行
   */
  collapseNewlines?: boolean;

  /**
   * 是否删除控制字符
   */
  removeControlCharacters?: boolean;
}

export interface QualityCheckResult {
  /**
   * 是否通过质量检查
   */
  valid: boolean;

  /**
   * 原始文本长度
   */
  originalLength: number;

  /**
   * Normalize 后文本长度
   */
  normalizedLength: number;

  /**
   * 文本质量评分
   *
   * 0 ~ 1
   */
  score: number;

  /**
   * 不通过原因
   */
  reasons: string[];
}
