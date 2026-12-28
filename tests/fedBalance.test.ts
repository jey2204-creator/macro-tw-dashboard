import { describe, expect, it } from 'vitest';
import { balanceAt, balanceState, balanceWeeks } from '../src/shared/fedBalance';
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

  it('分級門檻含邊界', () => {
    expect([1500, 1499, 300, 299, -299, -300, null].map(balanceState)).toEqual(['big', 'grow', 'grow', 'flat', 'flat', 'shrink', null]);
  });
});
