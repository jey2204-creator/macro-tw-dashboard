import { describe, expect, it } from 'vitest';
import { fedMoves } from '../src/shared/fedEquity';
import { balanceAt, balanceState, balanceWeeks, gdpShares, policyMix, rateDirAt } from '../src/shared/fedBalance';
import { addDays } from '../src/shared/dates';
import type { Bar } from '../src/shared/types';

const wk = (k: number, v: number): Bar => {
  const d = addDays('2026-01-07', k * 7);
  return [d, v, v, v, v];
};

describe('Fed 資產負債表', () => {
  it('換算單位：百萬美元 → 兆、億', () => {
    const w = balanceWeeks(Array.from({ length: 14 }, (_, k) => wk(k, 6_500_000 + k * 1_000)));
    expect(w[13]).toMatchObject({ total: 6.513, chg1w: 10, chg13w: 130 });
    expect(w[12]!.chg13w).toBeNull();
  });

  it('缺一週時不把兩週變化當成一週', () => {
    expect(balanceWeeks([wk(0, 6_500_000), wk(2, 6_510_000)])[1]!.chg1w).toBeNull();
  });

  it('週三資料延後 2 天才可用，超過 16 天視為沒有', () => {
    const w = balanceWeeks([wk(0, 6_500_000), wk(1, 6_600_000)]);
    const at = balanceAt(['2026-01-08', '2026-01-09', '2026-01-15', '2026-01-16', '2026-02-02'], w);
    expect(at.map((x) => x?.total ?? null)).toEqual([null, 6.5, 6.5, 6.6, null]);
  });

  it('利率方向: 動作後 6 個月內算升息或降息, 之後算不動', () => {
    const mv = fedMoves([['2025-01-01', 4], ['2025-03-01', 4.25], ['2026-01-01', 4]]);
    expect(['2025-02-01', '2025-08-31', '2025-09-01', '2026-01-02'].map((d) => rateDirAt(mv, d))).toEqual(['hold', 'hike', 'hold', 'cut']);
  });

  it('組合判讀: 溫和擴表不算雙寬鬆', () => {
    expect(policyMix('cut', 'big')).toBe('雙寬鬆');
    expect(policyMix('cut', 'grow')).not.toContain('雙寬鬆');
    expect(policyMix('hike', 'shrink')).toBe('雙緊縮');
  });

  it('占 GDP: 新一季要等公布 (季初 + 120 天) 才換分母', () => {
    const wk2 = (d: string): Bar => [d, 6_000_000, 6_000_000, 6_000_000, 6_000_000];
    const r = gdpShares(balanceWeeks([wk2('2026-07-22'), wk2('2026-10-21'), wk2('2026-10-28')]), [['2026-04-01', 30_000], ['2026-07-01', 40_000]]);
    // 7/22 + 2 天還沒到 4/1 + 120 天 → 沒有分母
    expect(r.map((x) => [x.date, x.pct, x.gdp])).toEqual([['2026-10-21', 20, 30], ['2026-10-28', 15, 40]]);
  });

  it('分級門檻含邊界', () => {
    expect([1500, 1499, 300, 299, -299, -300, null].map(balanceState)).toEqual(['big', 'grow', 'grow', 'flat', 'flat', 'shrink', null]);
  });
});
