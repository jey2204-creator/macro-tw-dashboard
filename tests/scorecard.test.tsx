// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EventsBar } from '../src/components/EventsBar';
import { INDICATOR_MAP } from '../src/shared/indicators';
import type { IndicatorOutlook } from '../src/shared/outlook';
import type { IndicatorEval, Regime } from '../src/shared/regime';
import { recentReleases, type ScheduledRelease } from '../src/shared/schedule';
import { scorecardKey, updateScorecard, verdictOf, type ScorecardFile } from '../src/shared/scorecard';
import type { Signal } from '../src/shared/types';

const at = (s: string) => new Date(`${s}+08:00`);
afterEach(cleanup);

/** 兩個指標：nfp（權重取實際定義）＋一個「其他」日資料指標 */
function mkRegime(nfp: Signal, nfpLast: string, other: Signal): Regime {
  const S = { bull: 1, neutral: 0, bear: -1 } as const;
  const ev = (id: string, sig: Signal, last: string, weight: number): IndicatorEval =>
    ({
      def: { ...INDICATOR_MAP[id]!, id, weight },
      points: [[last, 1]],
      signal: { signal: sig },
      stale: false,
      yoyGap: null,
      counted: true,
      excludedReason: null,
      contribution: S[sig] * weight,
    }) as unknown as IndicatorEval;
  const evals = [ev('nfp', nfp, nfpLast, 1), ev('us10y', other, '2026-12-04', 1)];
  const score = evals.reduce((s, e) => s + e.contribution, 0) / 2;
  return { evals, score, signal: 'neutral' } as unknown as Regime;
}

const jobs: ScheduledRelease = { kind: 'jobs', date: '2026-12-04', timeET: '08:30', period: '2026-11-01' };
const outlook = (_regime: Regime): Record<string, IndicatorOutlook> => ({
  nfp: {
    id: 'nfp',
    release: jobs,
    current: 'neutral',
    bands: [
      { signal: 'bear', lo: null, hi: 0 },
      { signal: 'neutral', lo: 1, hi: 100 },
      { signal: 'bull', lo: 101, hi: null },
    ],
    policy: null,
    forecast: null,
    impact: {} as IndicatorOutlook['impact'],
    pendingData: false,
    noYoyPeriod: null,
  },
});

describe('公布前預估 vs 公布後實際', () => {
  it('公布前記預估（覆蓋成最後一次）、資料進站後記實際並拆本項／其他', () => {
    const pre1 = mkRegime('neutral', '2026-10-01', 'neutral');
    let card: ScorecardFile | null = updateScorecard(null, pre1, outlook(pre1), at('2026-12-03T22:10:00'), [jobs]);
    const key = scorecardKey(jobs);
    expect(card.records[key]?.pre).toMatchObject({ now: 0, best: 0.5, worst: -0.5, nowRegime: 'neutral' });

    // 公布前最後一次：其他指標轉偏空 → 預估跟著更新
    const pre2 = mkRegime('neutral', '2026-10-01', 'bear');
    card = updateScorecard(card, pre2, outlook(pre2), at('2026-12-04T16:40:00'), [jobs]);
    expect(card.records[key]?.pre).toMatchObject({ now: -0.5, best: 0, worst: -1 });

    // 已公布但 FRED 還沒更新（最後一期仍是 10 月）→ 不記實際
    const lag = mkRegime('neutral', '2026-10-01', 'bear');
    card = updateScorecard(card, lag, {}, at('2026-12-04T22:10:00'), [jobs]);
    expect(card.records[key]?.post).toBeUndefined();

    // 資料進站：非農轉偏多、其他指標回中性
    const post = mkRegime('bull', '2026-11-01', 'neutral');
    card = updateScorecard(card, post, {}, at('2026-12-05T05:40:00'), [jobs]);
    const rec = card.records[key]!;
    expect(rec.post).toMatchObject({ score: 0.5, own: 0.5, others: 0.5 });
    expect(verdictOf(rec)).toBe('out');
    // 之後不再覆蓋
    const later = updateScorecard(card, mkRegime('bear', '2026-11-01', 'bear'), {}, at('2026-12-05T16:40:00'), [jobs]);
    expect(later.records[key]?.post?.score).toBe(0.5);
  });

  it('EventsBar：有紀錄顯示預估 → 實際，沒紀錄顯示「沒有預估紀錄」', () => {
    const now = at('2026-12-05T08:00:00');
    const past = recentReleases(now, 5).filter((r) => r.kind === 'jobs');
    expect(past.length).toBe(1);
    const key = scorecardKey(past[0]!);
    const card: ScorecardFile = {
      schemaVersion: 1,
      updatedAt: now.toISOString(),
      records: {
        [key]: {
          kind: 'jobs',
          date: past[0]!.date,
          releaseAt: '',
          pre: { at: '', now: -0.27, best: -0.22, worst: -0.32, nowRegime: 'bear', signals: {} },
          post: { at: '', score: -0.18, regime: 'neutral', signals: {}, own: 0.04, others: 0.05 },
        },
      },
    };
    const regime = { evals: [], score: 0, signal: 'neutral' } as unknown as Regime;
    render(<EventsBar regime={regime} outlooks={{}} now={now} onSelect={() => {}} scorecard={card} />);
    fireEvent.click(screen.getByRole('button', { name: /過去 5 天已公布/ }));
    const list = document.querySelector('.ev-past-list')!;
    expect(list.textContent).toContain('預估 −0.32～−0.22 → 實際 −0.18 ⚠️ 區間外｜🔄 偏空→中性｜本項 +0.04、其他 +0.05');
    cleanup();
    render(<EventsBar regime={regime} outlooks={{}} now={now} onSelect={() => {}} scorecard={null} />);
    fireEvent.click(screen.getByRole('button', { name: /過去 5 天已公布/ }));
    expect(document.querySelector('.ev-past-list')!.textContent).toContain('沒有預估紀錄');
  });
});
