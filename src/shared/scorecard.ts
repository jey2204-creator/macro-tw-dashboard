import { eventRange, scoreWith, type IndicatorOutlook } from './outlook';
import type { Regime } from './regime';
import { RELEASE_KINDS, releaseAt, type ScheduledRelease } from './schedule';
import type { Signal } from './types';

/**
 * 公布前預估 vs 公布後實際（事件列「過去 5 天已公布」用）。
 *
 * 每次「更新資料並部署」：
 *  - 還沒公布、14 天內、有區間的計分事件 → 記下這一刻的「預估」（總分、最好、最壞、相關指標當下的判斷）；
 *    每次都覆蓋，所以留下的是公布前最後一次（最接近公布）的預估
 *  - 已公布、資料已進網站、還沒記實際的 → 記下「實際」總分，並拆成「這次公布本身」與「其他指標同期變動」：
 *      本項＝實際總分 − 把相關指標換回公布前判斷的總分；其他＝後者 − 預估當時總分
 * 檔案放在 public/data（隨資料快取保存），從上線那天開始累積；上線前公布的事件沒有預估紀錄。
 * 參考用、不計分、不改任何判斷規則。
 */

export interface ScorePre {
  /** 記錄時間（ISO） */
  at: string;
  now: number;
  best: number;
  worst: number;
  nowRegime: Signal;
  /** 相關指標當時的判斷 */
  signals: Record<string, Signal>;
}

export interface ScorePost {
  at: string;
  score: number;
  regime: Signal;
  signals: Record<string, Signal>;
  /** 這次公布本身造成的總分變化 */
  own: number;
  /** 預估到實際之間，其他指標（美債、美元、股價…）造成的變化 */
  others: number;
}

export interface ScoreRecord {
  kind: ScheduledRelease['kind'];
  date: string;
  releaseAt: string;
  pre?: ScorePre;
  post?: ScorePost;
}

export interface ScorecardFile {
  schemaVersion: 1;
  updatedAt: string;
  records: Record<string, ScoreRecord>;
}

export const SCORECARD_FILE = 'event-scorecard.json';
/** 預估只記 14 天內的事件（和事件列一致） */
const PRE_DAYS = 14;
/** 公布後超過 10 天還沒記到實際就放棄（資料一直沒進網站，例如缺基期） */
const POST_GIVE_UP_DAYS = 10;
/** GDPNow 沒有新的一期可判斷資料是否進站：公布 3 小時後才記實際 */
const GDPNOW_WAIT_MS = 3 * 3600_000;
const DAY_MS = 86400_000;

export function scorecardKey(r: Pick<ScheduledRelease, 'kind' | 'date' | 'timeET'>): string {
  return `${r.kind}@${r.date}T${r.timeET}`;
}

export function emptyScorecard(now: Date): ScorecardFile {
  return { schemaVersion: 1, updatedAt: now.toISOString(), records: {} };
}

function scoredIds(r: ScheduledRelease, regime: Regime): string[] {
  return RELEASE_KINDS[r.kind].indicators.filter((id) => regime.evals.some((e) => e.def.id === id && e.def.weight > 0));
}

function signalsOf(regime: Regime, ids: readonly string[]): Record<string, Signal> {
  const out: Record<string, Signal> = {};
  for (const id of ids) {
    const e = regime.evals.find((x) => x.def.id === id);
    if (e) out[id] = e.signal.signal;
  }
  return out;
}

/** 這次公布的資料是否已經進網站 */
export function releaseDataIn(r: ScheduledRelease, regime: Regime, ids: readonly string[], now: Date): boolean {
  if (r.kind === 'gdpnow') return now.getTime() - Date.parse(releaseAt(r)) >= GDPNOW_WAIT_MS;
  return ids.every((id) => {
    const last = regime.evals.find((e) => e.def.id === id)?.points.at(-1)?.[0];
    if (!last) return false;
    // FOMC：聯邦基金目標區間是日資料，決議隔天生效 → 有決議日之後的資料點才算進站
    if (r.kind === 'fomc') return last > r.date;
    return !!r.period && last >= r.period;
  });
}

/** 依目前資料更新紀錄（不修改傳入的 prev） */
export function updateScorecard(
  prev: ScorecardFile | null,
  regime: Regime,
  outlooks: Record<string, IndicatorOutlook>,
  now: Date,
  schedule: readonly ScheduledRelease[],
): ScorecardFile {
  const t = now.getTime();
  const records: Record<string, ScoreRecord> = { ...(prev?.records ?? {}) };
  for (const r of schedule) {
    const at = Date.parse(releaseAt(r));
    const ids = scoredIds(r, regime);
    if (ids.length === 0) continue;
    const key = scorecardKey(r);
    const rec = records[key];
    if (at > t) {
      if (at - t > PRE_DAYS * DAY_MS) continue;
      const range = eventRange(regime, r, outlooks);
      if (!range) continue;
      records[key] = {
        kind: r.kind,
        date: r.date,
        releaseAt: releaseAt(r),
        pre: {
          at: now.toISOString(),
          now: range.now.score,
          best: range.best.score,
          worst: range.worst.score,
          nowRegime: range.now.regime,
          signals: signalsOf(regime, ids),
        },
      };
      continue;
    }
    if (!rec?.pre || rec.post) continue;
    if (t - at > POST_GIVE_UP_DAYS * DAY_MS) continue;
    if (!releaseDataIn(r, regime, ids, now)) continue;
    const actual = scoreWith(regime, {});
    const without = scoreWith(regime, rec.pre.signals);
    records[key] = {
      ...rec,
      post: {
        at: now.toISOString(),
        score: actual.score,
        regime: actual.regime,
        signals: signalsOf(regime, ids),
        own: actual.score - without.score,
        others: without.score - rec.pre.now,
      },
    };
  }
  return { schemaVersion: 1, updatedAt: now.toISOString(), records };
}

export type Verdict = 'in' | 'out';

/** 實際總分是否落在預估區間（容許四捨五入 0.005） */
export function verdictOf(rec: ScoreRecord): Verdict | null {
  if (!rec.pre || !rec.post) return null;
  const lo = Math.min(rec.pre.worst, rec.pre.best) - 0.005;
  const hi = Math.max(rec.pre.worst, rec.pre.best) + 0.005;
  return rec.post.score >= lo && rec.post.score <= hi ? 'in' : 'out';
}

export interface HitStats {
  /** 已有實際的筆數 */
  done: number;
  hit: number;
  miss: number;
  /** 結論翻轉次數 */
  flips: number;
  /** 已公布、還在等資料進站 */
  waiting: number;
}

/** 已有實際的紀錄（新→舊）＋命中統計 */
export function scorecardHistory(card: ScorecardFile | null, now: Date): { done: ScoreRecord[]; stats: HitStats } {
  const recs = Object.values(card?.records ?? {});
  const t = now.getTime();
  const done = recs
    .filter((r) => r.pre && r.post)
    .sort((a, b) => (b.releaseAt || b.date).localeCompare(a.releaseAt || a.date));
  const hit = done.filter((r) => verdictOf(r) === 'in').length;
  return {
    done,
    stats: {
      done: done.length,
      hit,
      miss: done.length - hit,
      flips: done.filter((r) => r.post!.regime !== r.pre!.nowRegime).length,
      waiting: recs.filter((r) => r.pre && !r.post && r.releaseAt && Date.parse(r.releaseAt) <= t).length,
    },
  };
}
