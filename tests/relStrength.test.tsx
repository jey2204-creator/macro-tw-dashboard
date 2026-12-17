// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INDICATOR_MAP } from '../src/shared/indicators';
import {
  analyzeRelStrength,
  earliestCommon,
  isLocalLow,
  recentLowDate,
  relLine,
  requestedBase,
  resolveBase,
  RS_HERO,
  RS_IDS,
  RS_SERIES,
  windowReturn,
} from '../src/shared/relStrength';
import type { Bar, SeriesFile } from '../src/shared/types';

// lightweight-charts 需要 canvas，jsdom 沒有：以假物件記錄序列配置
const chartLog = { series: [] as { width: number; n: number; first: number }[], priceLines: [] as number[], labels: [] as string[] };
vi.mock('lightweight-charts', () => {
  const ts = {
    fitContent: () => {},
    setVisibleLogicalRange: () => {},
    applyOptions: () => {},
    subscribeVisibleLogicalRangeChange: () => {},
    getVisibleRange: () => null,
    timeToCoordinate: () => null,
    width: () => 360,
  };
  return {
    createChart: () => ({
      addSeries: (_type: string, opts: { lineWidth: number }) => {
        const rec = { width: opts.lineWidth, n: 0, first: NaN };
        chartLog.series.push(rec);
        return {
          setData: (d: { value: number }[]) => {
            rec.n = d.length;
            rec.first = d[0]?.value ?? NaN;
          },
          createPriceLine: (o: { price: number }) => chartLog.priceLines.push(o.price),
          attachPrimitive: () => {},
        };
      },
      panes: () => [{}],
      priceScale: () => ({ applyOptions: () => {} }),
      timeScale: () => ts,
      subscribeCrosshairMove: () => {},
      unsubscribeCrosshairMove: () => {},
      applyOptions: () => {},
      remove: () => {},
    }),
    LineSeries: 'Line',
    ColorType: { Solid: 'solid' },
    CrosshairMode: { Normal: 0 },
    LineStyle: { Dashed: 2 },
    MismatchDirection: { NearestLeft: -1 },
  };
});
vi.mock('../src/lib/lineLabels', () => ({
  LineLabels: class {
    constructor(labels: { text: string }[]) {
      chartLog.labels = labels.map((l) => l.text);
    }
  },
}));

const { RelStrengthPanel } = await import('../src/components/RelStrengthPanel');

const flat = (d: string, c: number): Bar => [d, c, c, c, c];
/** 2025-01-01 起連續 N 個平日 */
function weekdays(n: number): string[] {
  const out: string[] = [];
  for (let t = Date.UTC(2025, 0, 1); out.length < n; t += 86_400_000) {
    const wd = new Date(t).getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}
const N = 500;
const DAYS = weekdays(N);
const LOW_I = N - 20;
const bars = (f: (i: number) => number, from = 0): Bar[] => DAYS.slice(from).map((d, k) => flat(d, f(k + from)));
// 美光：一路 100，倒數第 20 天跌到 60（低點），之後每天 +2 → 最新 98
const mu = bars((i) => (i < LOW_I - 5 ? 100 : i < LOW_I ? 100 - (i - (LOW_I - 5)) * 8 : 60 + (i - LOW_I) * 2));
const DATA: Record<string, Bar[]> = {
  mu_adj: mu,
  nasdaq: bars((i) => 20000 + i * 10),
  mags_adj: bars((i) => 50 + i * 0.01, 100), // 較晚上市
  sox: bars((i) => 5000 + i * 5),
  tsm_adj: bars(() => 200),
  nvda_adj: bars((i) => 150 - i * 0.05),
};
const LAST = DAYS[N - 1]!;
const LOW = DAYS[LOW_I]!;

describe('相對強弱計算', () => {
  it('四檔新序列：還原股價、隱藏、不計分', () => {
    for (const id of ['mu_adj', 'nvda_adj', 'tsm_adj', 'mags_adj']) {
      const d = INDICATOR_MAP[id]!;
      expect(d.hidden).toBe(true);
      expect(d.weight).toBe(0);
      expect(d.sources[0]!.provider).toBe('yahoo_adj');
    }
    expect(RS_IDS.every((id) => INDICATOR_MAP[id])).toBe(true);
    expect(RS_SERIES.filter((s) => s.hero)).toHaveLength(1);
  });

  it('起算日落在假日往前取最後一個交易日；早於共同起點改用共同起點', () => {
    const sat = '2025-01-04';
    expect(resolveBase(mu, sat, null)).toBe('2025-01-03');
    expect(earliestCommon(DATA)).toBe(DAYS[100]);
    expect(resolveBase(mu, '2025-01-02', DAYS[100]!)).toBe(DAYS[100]);
    expect(requestedBase('YTD', '2026-12-16', null)).toBe('2025-12-31');
    expect(requestedBase('CUSTOM', LAST, '2026-11-20')).toBe('2026-11-20');
  });

  it('自起算日歸零；固定比較窗資料不夠長回傳 null', () => {
    const l = relLine(RS_HERO, mu, LOW)!;
    expect(l.points[0]).toEqual([LOW, 0]);
    expect(l.baseClose).toBe(60);
    expect(l.last).toBeCloseTo((98 / 60 - 1) * 100, 6);
    expect(windowReturn(DATA.tsm_adj!, 1)).toBe(0);
    expect(windowReturn(DATA.mags_adj!.slice(-10), 12)).toBeNull();
  });

  it('從主角低點起算：排第一並標示是低點；固定起算日名次不同', () => {
    expect(recentLowDate(mu)).toBe(LOW);
    expect(isLocalLow(mu, LOW)).toBe(true);
    expect(isLocalLow(mu, DAYS[200]!)).toBe(false); // 橫盤：每天都是最低，不算
    expect(isLocalLow(mu, LAST)).toBe(false); // 右邊沒有資料，還不知道
    const a = analyzeRelStrength(DATA, LOW)!;
    expect(a.base).toBe(LOW);
    expect(a.baseIsHeroLow).toBe(true);
    expect(a.rows[0]!.def.id).toBe('mu_adj');
    expect(a.heroRank.since).toBe(1);
    expect(a.heroRank.of).toBe(6);
    // 1 年：美光 100 → 98 是負的，那斯達克、費半、大七都是正的
    expect(a.heroRank.windows['1Y']).toBeGreaterThan(1);
    const nvda = a.rows.find((r) => r.def.id === 'nvda_adj')!;
    expect(nvda.heroGap).toBeCloseTo(a.rows[0]!.sinceBase! - nvda.sinceBase!, 6);
  });
});

function series(id: string, data: Bar[]): SeriesFile {
  return {
    id,
    source: { provider: 'yahoo', symbol: id, url: '' },
    status: 'ok',
    fetchedAt: '2026-12-17T00:00:00Z',
    lastSuccessAt: '2026-12-17T00:00:00Z',
    lastDate: data.at(-1)?.[0] ?? null,
    closeOnly: false,
    partial: false,
    errors: [],
    data,
  };
}
const stub = (data: Record<string, Bar[]>) =>
  vi.stubGlobal('fetch', (url: string) => {
    const id = /series\/([a-z0-9_]+)\.json/.exec(url)?.[1] ?? '';
    const f = data[id];
    return Promise.resolve(f ? new Response(JSON.stringify(series(id, f)), { status: 200 }) : new Response('not found', { status: 404 }));
  });

describe('相對強弱面板', () => {
  beforeEach(() => {
    chartLog.series = [];
    chartLog.priceLines = [];
    chartLog.labels = [];
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('六條線都從 0 起、主角最粗、畫 0% 線；表格六列依漲幅排序', async () => {
    stub(DATA);
    render(<RelStrengthPanel version="rs1" themeKey="auto-false-tw" />);
    await waitFor(() => expect(chartLog.series.length).toBe(6));
    expect(chartLog.series.every((s) => s.first === 0)).toBe(true);
    expect(chartLog.series.filter((s) => s.width === 3)).toHaveLength(1);
    expect(chartLog.priceLines).toEqual([0]);
    expect(chartLog.labels.some((t) => t.startsWith('美光 '))).toBe(true);
    const rows = [...document.querySelectorAll('.rs-table tbody tr')];
    expect(rows).toHaveLength(6);
    expect(document.querySelectorAll('.rs-table tbody tr.hl')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '3個月' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('按「從美光低點起算」→ 改成自訂起算日、出現低點提醒並記住', async () => {
    stub(DATA);
    render(<RelStrengthPanel version="rs2" themeKey="auto-false-tw" />);
    await waitFor(() => expect(chartLog.series.length).toBe(6));
    expect(document.querySelector('[role="note"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /從美光近 3 個月低點/ }));
    await waitFor(() => expect(document.querySelector('[role="note"]')?.textContent).toContain('最低收盤'));
    expect(window.localStorage.getItem('rs-range')).toBe('CUSTOM');
    expect(window.localStorage.getItem('rs-base')).toBe(LOW);
    expect((screen.getByLabelText('自訂起算日') as HTMLInputElement).value).toBe(LOW);
    expect(document.querySelector('.cr-verdict')!.textContent).toContain('第 1');
  });

  it('有序列載入失敗時顯示錯誤、不畫圖', async () => {
    stub(Object.fromEntries(Object.entries(DATA).filter(([id]) => id !== 'mags_adj')));
    render(<RelStrengthPanel version="rs3" themeKey="auto-false-tw" />);
    await waitFor(() => expect(screen.getByText(/載入失敗/)).toBeTruthy());
    expect(chartLog.series).toHaveLength(0);
  });
});
