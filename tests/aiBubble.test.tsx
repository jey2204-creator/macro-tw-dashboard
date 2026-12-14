// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AI_CAPEX, capexRow, creditRow, fedRow, stageOf, tenRow, valuationRow, type CapexFile, type CheckRow } from '../src/shared/aiBubble';
import type { Point } from '../src/shared/timeseries';

afterEach(cleanup);

/** 從 start 起每天一點（不跳週末，測試用） */
const daily = (start: string, vals: number[]): Point[] =>
  vals.map((v, i) => {
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return [d.toISOString().slice(0, 10), v];
  });
const flat = (start: string, n: number, v: number) => daily(start, Array.from({ length: n }, () => v));

const capex = (changes: Array<[CapexFile['companies'][number]['change'], 'supply' | 'demand' | undefined]>): CapexFile => ({
  season: 'T',
  asOf: '2026-10-29',
  nextUpdate: '下季',
  companies: changes.map(([change, reason], i) => ({ name: `C${i}`, guide: 'x', change, reason, detail: 'd', source: 'https://example.com' })),
});

describe('aiBubble', () => {
  it('Fed：半年內升息＝橘；升息又到 4.5% 以上＝紅；沒升＝綠；2000 欄取 2000-03-10 舊目標利率', () => {
    const legacy: Point[] = [['1999-11-16', 5.5], ['2000-02-02', 5.75], ['2000-05-16', 6.5]];
    const hiking = [...flat('2026-01-01', 200, 3.75), ...flat('2026-07-20', 150, 4.25)];
    const r = fedRow(hiking, legacy);
    expect(r.lamp).toBe('yellowred');
    expect(r.then).toContain('5.75%');
    expect(fedRow([...flat('2026-01-01', 200, 4), ...flat('2026-07-20', 150, 4.75)], legacy).lamp).toBe('red');
    expect(fedRow(flat('2026-01-01', 300, 4.25), legacy).lamp).toBe('green');
    const cut = fedRow([...flat('2026-01-01', 200, 4.25), ...flat('2026-07-20', 150, 3.75)], legacy);
    expect(cut.lamp).toBe('green');
    expect(cut.why).toContain('降息性質判定');
    expect(fedRow([], legacy).lamp).toBeNull();
  });

  it('美債 10Y：≥4.5% 或 3 個月升 0.5pp＝橘；≥5% 且 3 個月升 0.3pp＝紅', () => {
    expect(tenRow([...flat('2026-01-01', 61, 4.0), ['2026-12-01', 4.2]]).lamp).toBe('green');
    expect(tenRow([...flat('2026-01-01', 61, 4.95), ['2026-12-01', 5.01]]).lamp).toBe('yellowred');
    expect(tenRow([...flat('2026-01-01', 61, 3.5), ['2026-12-01', 4.1]]).lamp).toBe('yellowred');
    expect(tenRow([...flat('2026-01-01', 61, 4.6), ['2026-12-01', 5.0]]).lamp).toBe('red');
  });

  it('資本支出：沒下修＝綠；供給延遲下修＝橘；1 家需求下修＝橘；2 家需求下修＝紅', () => {
    expect(capexRow(capex([['up', undefined], ['hold', undefined]])).lamp).toBe('green');
    const supply = capexRow(capex([['up', undefined], ['down', 'supply']]));
    expect(supply.lamp).toBe('yellowred');
    expect(supply.why).toContain('供給延遲');
    expect(capexRow(capex([['down', 'demand'], ['up', undefined]])).lamp).toBe('yellowred');
    expect(capexRow(capex([['down', 'demand'], ['down', 'demand']])).lamp).toBe('red');
    // 設定檔：四家、Microsoft 為供給延遲下修
    expect(AI_CAPEX.companies.map((c) => c.name)).toEqual(['Amazon', 'Alphabet', 'Microsoft', 'Meta']);
    expect(capexRow(AI_CAPEX).lamp).toBe('yellowred');
  });

  it('信用：3 個月擴大 0.5pp＝橘；≥5% 或 20 日擴大 1pp＝紅（同美股風險溫度）', () => {
    expect(creditRow([...flat('2026-01-01', 61, 3), ['2026-12-01', 3.2]]).lamp).toBe('green');
    // 3 個月 +1.06pp 但 1 個月只 +0.56pp：橘，不是紅
    const slow = [...flat('2026-01-01', 40, 2.7), ...flat('2026-02-10', 21, 3.2), ['2026-12-01', 3.76]] as Point[];
    expect(creditRow(slow).lamp).toBe('yellowred');
    expect(creditRow([...flat('2026-01-01', 61, 3), ['2026-12-01', 4.1]]).lamp).toBe('red');
    expect(creditRow([...flat('2026-01-01', 61, 5.2), ['2026-12-01', 5.2]]).lamp).toBe('red');
  });

  it('估值：CAPE ≥35＝橘；CAPE ≥40 且 RSP÷SPY 半年跌 5%＝紅；漲勢擴散時註明', () => {
    const spy = flat('2026-01-01', 200, 100);
    const rspUp = daily('2026-01-01', Array.from({ length: 200 }, (_, i) => 30 + i * 0.02));
    const rspDown = daily('2026-01-01', Array.from({ length: 200 }, (_, i) => 30 - i * 0.02));
    const cape = (v: number): Point[] => [['2000-03-01', 43.22], ['2026-11-20', v]];
    expect(valuationRow(cape(30), rspUp, spy).lamp).toBe('green');
    const warm = valuationRow(cape(36.4), rspUp, spy);
    expect(warm.lamp).toBe('yellowred');
    expect(warm.why).toContain('擴散');
    expect(warm.then).toContain('43.2');
    expect(valuationRow(cape(41), rspDown, spy).lamp).toBe('red');
    expect(valuationRow(cape(30), rspDown, spy).lamp).toBe('yellowred');
  });

  it('階段：紅 2 橘 1；0–2 擴張、3–5 過熱、6+ 頂部；資本支出紅燈一律破裂訊號；缺資料的列不計', () => {
    const row = (key: CheckRow['key'], lamp: CheckRow['lamp']): CheckRow => ({ key, icon: '', label: '', lamp, now: '', then: '', why: '', asOf: null });
    expect(stageOf([row('fed', 'green'), row('ten', 'yellowred'), row('capex', 'green')]).label).toBe('擴張期');
    const hot = stageOf([row('fed', 'yellowred'), row('ten', 'yellowred'), row('capex', 'yellowred'), row('credit', 'yellowred'), row('valuation', 'green')]);
    expect([hot.score, hot.max, hot.label]).toEqual([4, 10, '過熱期']);
    expect(stageOf([row('fed', 'red'), row('ten', 'red'), row('credit', 'red')]).label).toBe('頂部風險');
    expect(stageOf([row('capex', 'red')]).label).toBe('破裂訊號');
    expect(stageOf([row('fed', null), row('ten', 'green')]).max).toBe(2);
  });
});

describe('AiBubblePanel', () => {
  it('沒有資料時顯示載入中、標題與說明收起', async () => {
    const { AiBubblePanel } = await import('../src/components/AiBubblePanel');
    const { container } = render(<AiBubblePanel version="v" />);
    expect(screen.getByText(/AI 泡沫觸發檢查表/)).toBeTruthy();
    expect(container.querySelector('#sec-ai')).toBeTruthy();
    expect(container.querySelector('details')!.open).toBe(false);
  });
});
