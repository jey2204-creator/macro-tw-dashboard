/**
 * 均線超出窗格提示用哪一根加權 K 棒：可見範圍右緣日期當天或之前最後一根。
 * 用日期不用 logical index：跨市場圖表的時間軸混合了美股等其他序列的日期，logical index 不等於加權的第幾根。
 * 沒有範圍、或右緣超出資料尾端時用最新一根；右緣早於第一根時用第一根。
 */
export function offMaIndex(rightDate: string | null, dates: readonly string[]): number {
  const n = dates.length;
  if (n === 0) return 0;
  if (!rightDate || rightDate >= dates[n - 1]!) return n - 1;
  let lo = 0;
  let hi = n - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid]! <= rightDate) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
