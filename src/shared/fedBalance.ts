import { addDays, daysBetween } from './dates';
import type { Bar } from './types';

/**
 * Fed 資產負債表（WALCL）：擴表還是縮表（參考、不計分、不是風險燈）。
 * 用 13 週（約一季）變化判讀；單週會被月底、年底、附買回操作干擾，只當柱狀圖看。
 *
 * 只看得出「規模與速度」，看不出「目的」：是不是 QE 要看 FOMC 聲明
 * （例：2019 下半年買短債、2023-03 銀行緊急貸款都讓總資產大增，但都不是 QE）。
 */

/** 週三資料週四傍晚公布：延後 2 天才算可用（與淨流動性同一口徑） */
export const BS_LAG_DAYS = 2;
/** 13 週變化在 ±300 億美元內＝持平 */
export const BS_FLAT = 300;
/** 13 週增加 ≥ 1,500 億美元＝大幅擴表。QE2、QE3 期間約 +1,700～2,900 億；2026 年準備金購債最高約 +1,240 億 */
export const BS_BIG = 1500;

export interface BalanceWeek {
  /** 資料日（週三） */
  date: string;
  /** 兆美元 */
  total: number;
  /** 與前一週相比（億美元） */
  chg1w: number | null;
  /** 與 13 週前相比（億美元） */
  chg13w: number | null;
}

/** WALCL 單位是百萬美元：÷100＝億、÷1,000,000＝兆 */
export function balanceWeeks(walcl: readonly Bar[]): BalanceWeek[] {
  const diff = (i: number, k: number): number | null => {
    const a = walcl[i - k];
    const b = walcl[i]!;
    // 中間缺週就不算，避免把兩週的變化當成一週
    return a && Math.abs(daysBetween(a[0], b[0]) - k * 7) <= 3 ? (b[4] - a[4]) / 100 : null;
  };
  return walcl.map((b, i) => ({ date: b[0], total: b[4] / 1_000_000, chg1w: diff(i, 1), chg13w: diff(i, 13) }));
}

/** 每個交易日當時已公布的最新一週；超過 16 天沒更新視為沒有資料 */
export function balanceAt(dates: readonly string[], weeks: readonly BalanceWeek[]): (BalanceWeek | null)[] {
  let w = -1;
  return dates.map((d) => {
    const usable = addDays(d, -BS_LAG_DAYS);
    while (w + 1 < weeks.length && weeks[w + 1]!.date <= usable) w++;
    return w >= 0 && daysBetween(weeks[w]!.date, d) <= 16 ? weeks[w]! : null;
  });
}

export type BalanceState = 'big' | 'grow' | 'flat' | 'shrink';
export const BALANCE_TEXT: Record<BalanceState, string> = { big: '大幅擴表', grow: '溫和擴表', flat: '大致持平', shrink: '縮表' };

export function balanceState(chg13w: number | null): BalanceState | null {
  if (chg13w === null) return null;
  if (chg13w >= BS_BIG) return 'big';
  if (chg13w >= BS_FLAT) return 'grow';
  return chg13w <= -BS_FLAT ? 'shrink' : 'flat';
}

/** 政策轉折（人工維護；宣布日或生效日）。label 空字串＝只畫點，避免和前一個標籤疊在一起 */
export const BALANCE_EVENTS: readonly { date: string; label: string; ease: boolean }[] = [
  { date: '2008-11-25', label: 'QE1', ease: true },
  { date: '2010-11-03', label: 'QE2', ease: true },
  { date: '2012-09-13', label: 'QE3', ease: true },
  { date: '2017-10-02', label: 'QT1', ease: false },
  { date: '2020-03-23', label: 'QE4', ease: true },
  { date: '2022-06-01', label: 'QT2', ease: false },
  { date: '2025-12-12', label: '購債', ease: true },
  { date: '2026-12-14', label: '', ease: true },
];
