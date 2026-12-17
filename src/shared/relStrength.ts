import { addMonths } from './dates';
import type { Bar } from './types';

/**
 * 科技股相對強弱：把幾條線都從同一天歸零，比較「從那天起誰漲得多」。
 * 純描述、不計分；起算日怎麼選會直接決定排名（從某一檔的低點起算，那一檔一定最強），
 * 所以面板同時列出 1 個月／3 個月／半年／1 年四個固定起算日的結果，並在起算日落在主角低點時提醒。
 */

export interface RsSeriesDef {
  /** 資料序列 id（public/data/series/<id>.json） */
  id: string;
  name: string;
  ticker: string;
  /** 線色（CSS 變數） */
  colorVar: string;
  hero?: boolean;
}

/** 主角排第一；其餘是對照 */
export const RS_SERIES: readonly RsSeriesDef[] = [
  { id: 'mu_adj', name: '美光', ticker: 'MU', colorVar: '--accent', hero: true },
  { id: 'nasdaq', name: '那斯達克', ticker: '^IXIC', colorVar: '--ma60' },
  { id: 'mags_adj', name: '大七', ticker: 'MAGS', colorVar: '--ma10' },
  { id: 'sox', name: '費半', ticker: '^SOX', colorVar: '--lamp-yellowblue' },
  { id: 'tsm_adj', name: '台積電ADR', ticker: 'TSM', colorVar: '--ma120' },
  { id: 'nvda_adj', name: '輝達', ticker: 'NVDA', colorVar: '--ma240' },
];
export const RS_IDS = RS_SERIES.map((s) => s.id);
export const RS_HERO = RS_SERIES.find((s) => s.hero)!;

export const RS_RANGES = ['1M', '3M', '6M', 'YTD', '1Y', 'CUSTOM'] as const;
export type RsRange = (typeof RS_RANGES)[number];
/** 固定比較窗（表格欄位），與起算日無關 */
export const RS_WINDOWS = [
  { key: '1M', label: '1個月', months: 1 },
  { key: '3M', label: '3個月', months: 3 },
  { key: '6M', label: '半年', months: 6 },
  { key: '1Y', label: '1年', months: 12 },
] as const;
export type RsWindowKey = (typeof RS_WINDOWS)[number]['key'];

/** 起算日前後各看幾個交易日，判斷是不是主角的區間低點 */
export const LOW_NEIGHBOR_DAYS = 10;
/** 低點要比前後區間的最高收盤低至少這麼多（%）才算；橫盤時每一天都是「最低」，不該提醒 */
export const LOW_MIN_DEPTH_PCT = 5;
/** 「主角近期低點」按鈕回看幾個月 */
export const LOW_LOOKBACK_MONTHS = 3;

/** 最後一筆日期 ≤ date 的索引；沒有回傳 -1 */
export function idxAtOrBefore(bars: readonly Bar[], date: string): number {
  let lo = 0;
  let hi = bars.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid]![0] <= date) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** 區間按鈕對應的起算日（以最新一根為基準）；自訂時用傳入的日期 */
export function requestedBase(range: RsRange, lastDate: string, custom: string | null): string {
  switch (range) {
    case '1M':
      return addMonths(lastDate, -1);
    case '3M':
      return addMonths(lastDate, -3);
    case '6M':
      return addMonths(lastDate, -6);
    case '1Y':
      return addMonths(lastDate, -12);
    case 'YTD':
      // 去年最後一個交易日收盤＝今年以來的起點
      return `${Number(lastDate.slice(0, 4)) - 1}-12-31`;
    case 'CUSTOM':
      return custom ?? addMonths(lastDate, -1);
  }
}

/** 所有線都有資料的最早日期（自訂起算日不能早於這天） */
export function earliestCommon(data: Readonly<Record<string, readonly Bar[]>>, ids: readonly string[] = RS_IDS): string | null {
  let out: string | null = null;
  for (const id of ids) {
    const first = data[id]?.[0]?.[0];
    if (!first) return null;
    if (out === null || first > out) out = first;
  }
  return out;
}

/**
 * 實際起算日：主角在「要求日期」當天或之前最後一個交易日（要求日期落在假日時往前取，＝那天之前的最後收盤）；
 * 早於共同起點時改用共同起點之後主角的第一個交易日
 */
export function resolveBase(hero: readonly Bar[], requested: string, minDate: string | null): string | null {
  if (hero.length === 0) return null;
  const want = minDate && requested < minDate ? minDate : requested;
  const i = idxAtOrBefore(hero, want);
  if (i >= 0 && (!minDate || hero[i]![0] >= minDate)) return hero[i]![0];
  const j = hero.findIndex((b) => b[0] >= want);
  return j >= 0 ? hero[j]![0] : null;
}

export interface RsLine {
  def: RsSeriesDef;
  /** 起算日收盤（該序列在起算日當天或之前最後一筆） */
  baseClose: number;
  /** [日期, 自起算日漲跌 %]，第一點＝起算日 0% */
  points: [string, number][];
  /** 最新一筆的漲跌 % */
  last: number;
  lastDate: string;
}

/** 單一序列自起算日的累計漲跌 %；起算日沒有資料回傳 null */
export function relLine(def: RsSeriesDef, bars: readonly Bar[], base: string): RsLine | null {
  const i = idxAtOrBefore(bars, base);
  if (i < 0) return null;
  const baseClose = bars[i]![4];
  if (!(baseClose > 0)) return null;
  const points: [string, number][] = [[base, 0]];
  for (let k = i + 1; k < bars.length; k++) points.push([bars[k]![0], (bars[k]![4] / baseClose - 1) * 100]);
  const lastPt = points.at(-1)!;
  return { def, baseClose, points, last: lastPt[1], lastDate: lastPt[0] };
}

/** 最新收盤相對「months 個月前當天或之前最後收盤」的漲跌 %；資料不夠長回傳 null */
export function windowReturn(bars: readonly Bar[], months: number): number | null {
  const last = bars.at(-1);
  if (!last) return null;
  const want = addMonths(last[0], -months);
  if (bars[0]![0] > want) return null;
  const i = idxAtOrBefore(bars, want);
  if (i < 0 || !(bars[i]![4] > 0)) return null;
  return (last[4] / bars[i]![4] - 1) * 100;
}

/** 起算日是不是主角的區間低點（前後各 LOW_NEIGHBOR_DAYS 個交易日內的最低收盤，且比區間最高收盤低 ≥ LOW_MIN_DEPTH_PCT） */
export function isLocalLow(bars: readonly Bar[], date: string, neighbor = LOW_NEIGHBOR_DAYS): boolean {
  const i = idxAtOrBefore(bars, date);
  if (i < 0 || bars[i]![0] !== date) return false;
  const lo = Math.max(0, i - neighbor);
  const hi = Math.min(bars.length - 1, i + neighbor);
  // 右邊還沒有足夠的交易日時（起算日太靠近最新一根）不判定：還不知道是不是低點
  if (hi - i < Math.min(neighbor, 3)) return false;
  let top = bars[i]![4];
  for (let k = lo; k <= hi; k++) {
    if (bars[k]![4] < bars[i]![4]) return false;
    top = Math.max(top, bars[k]![4]);
  }
  return bars[i]![4] <= top * (1 - LOW_MIN_DEPTH_PCT / 100);
}

/** 主角近 months 個月的最低收盤日 */
export function recentLowDate(bars: readonly Bar[], months = LOW_LOOKBACK_MONTHS): string | null {
  const last = bars.at(-1);
  if (!last) return null;
  const from = addMonths(last[0], -months);
  let best: Bar | null = null;
  for (let k = bars.length - 1; k >= 0 && bars[k]![0] >= from; k--) if (best === null || bars[k]![4] <= best[4]) best = bars[k]!;
  return best ? best[0] : null;
}

export interface RsRow {
  def: RsSeriesDef;
  /** 自起算日漲跌 % */
  sinceBase: number | null;
  /** 主角 − 這一列（百分點）；主角自己為 null */
  heroGap: number | null;
  windows: Record<RsWindowKey, number | null>;
}

export interface RsAnalysis {
  /** 實際起算日 */
  base: string;
  lastDate: string;
  lines: RsLine[];
  /** 依自起算日漲跌由大到小 */
  rows: RsRow[];
  /** 主角在各固定比較窗的名次（1＝最強）與有資料的線數 */
  heroRank: { since: number | null; windows: Record<RsWindowKey, number | null>; of: number };
  /** 起算日是主角的區間低點 */
  baseIsHeroLow: boolean;
}

function rankOf(values: readonly (number | null)[], idx: number): number | null {
  const v = values[idx];
  if (v === null || v === undefined) return null;
  return 1 + values.filter((x) => x !== null && x !== undefined && x > v).length;
}

export function analyzeRelStrength(
  data: Readonly<Record<string, readonly Bar[]>>,
  requested: string,
  defs: readonly RsSeriesDef[] = RS_SERIES,
): RsAnalysis | null {
  const heroDef = defs.find((d) => d.hero) ?? defs[0]!;
  const hero = data[heroDef.id] ?? [];
  const base = resolveBase(hero, requested, earliestCommon(data, defs.map((d) => d.id)));
  const lastDate = hero.at(-1)?.[0];
  if (!base || !lastDate) return null;
  const lines = defs.flatMap((d) => {
    const l = relLine(d, data[d.id] ?? [], base);
    return l ? [l] : [];
  });
  const heroLine = lines.find((l) => l.def.id === heroDef.id);
  if (!heroLine) return null;
  const rowsRaw: RsRow[] = defs.map((d) => {
    const l = lines.find((x) => x.def.id === d.id);
    const bars = data[d.id] ?? [];
    const windows = Object.fromEntries(RS_WINDOWS.map((w) => [w.key, windowReturn(bars, w.months)])) as Record<RsWindowKey, number | null>;
    return { def: d, sinceBase: l ? l.last : null, heroGap: d.id === heroDef.id || !l ? null : heroLine.last - l.last, windows };
  });
  const heroIdx = rowsRaw.findIndex((r) => r.def.id === heroDef.id);
  const heroRank = {
    since: rankOf(rowsRaw.map((r) => r.sinceBase), heroIdx),
    windows: Object.fromEntries(RS_WINDOWS.map((w) => [w.key, rankOf(rowsRaw.map((r) => r.windows[w.key]), heroIdx)])) as Record<RsWindowKey, number | null>,
    of: rowsRaw.length,
  };
  const rows = [...rowsRaw].sort((a, b) => (b.sinceBase ?? -Infinity) - (a.sinceBase ?? -Infinity));
  return { base, lastDate, lines, rows, heroRank, baseIsHeroLow: isLocalLow(hero, base) };
}
