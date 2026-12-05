/** 1–99 的阿拉伯数字转中文，用于「第五卷 / 第 3 章」这类标题。 */
const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function chineseNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return String(value);
  if (value < 10) return DIGITS[value];
  if (value < 20) return `十${value % 10 === 0 ? '' : DIGITS[value % 10]}`;
  const tens = Math.floor(value / 10);
  const rest = value % 10;
  return `${DIGITS[tens]}十${rest === 0 ? '' : DIGITS[rest]}`;
}
