import geoFile from '../../config/geo-events.json';
import { addDays, daysBetween, todayInTaipei } from './dates';

/**
 * 重大事件（config/geo-events.json，人工維護）：APEC、G20、川習會、關稅期限、美國選舉、戰爭轉折日（俄烏開戰、停火、和談；美軍直接出兵：2001 阿富汗、2003 伊拉克、2025 空襲伊朗核設施、2026 委內瑞拉、2026 美伊戰爭、2026 空襲古巴、2027 再度空襲伊朗與伊朗油輪禁令）、關稅轉折日（2018–2019 第一次貿易戰、2025 對等關稅）、科技大會（黃仁勳在 GTC、CES、COMPUTEX 的主題演講、TPCA 台灣電路板展、SEMICON Taiwan、OCP 全球高峰會，2023 年起）、NVIDIA 財報（2023 年起每季）、美國國會聽證會（Fed 主席提名與半年度貨幣政策報告，2026 年起；2026-12 黃仁勳、盧特尼克：NVIDIA 晶片流入中國的調查）、訴訟（大型科技股重大案件的判決、和解、罰款宣判與開庭日，Meta 2025 年起：FTC 反壟斷一審、青少年／成癮案判決、多州和解、劍橋分析案罰款、2027 學區指標審判）、Fed 升降息（利率真的有變的 FOMC 決議，2026 年起；只標在 K 棒上，事件列與行事曆已有 FOMC）、晶片法規（美國晶片立法與出口管制規則：2022-08 晶片法案、2022-10 對中管制、2026-12 出口管制現代化法案）。
 * 沒有公布數字 → 算不出門檻，一律不計分；一年不到 10 筆 → 不做回測、不列反應日統計。
 * 用途：①頁首事件列與行事曆訂閱（事前提醒）②跨市場對照加權 K 棒上方的 ■ 標記（事後看台股怎麼反應）。
 */

export type GeoType = 'summit' | 'bilateral' | 'election' | 'deadline' | 'war' | 'shock' | 'tariff' | 'tech' | 'earnings' | 'hearing' | 'court' | 'fed' | 'law';

export const GEO_TYPE_TEXT: Record<GeoType, string> = { summit: '峰會', bilateral: '雙邊會談', election: '選舉', deadline: '期限', war: '戰爭', shock: '突發', tariff: '關稅', tech: '科技大會', earnings: '財報', hearing: '聽證會', court: '訴訟', fed: '升降息', law: '晶片法規' };

/** 事件列／行事曆的圖示：科技大會 🎤、財報 📊、聽證會 🏛️、訴訟 ⚖️、升降息 🏦、晶片法規 📜，其餘 🌐 */
export const geoIcon = (e: Pick<GeoEvent, 'type'>): string => (e.type === 'tech' ? '🎤' : e.type === 'earnings' ? '📊' : e.type === 'hearing' ? '🏛️' : e.type === 'court' ? '⚖️' : e.type === 'fed' ? '🏦' : e.type === 'law' ? '📜' : '🌐');

export interface GeoEvent {
  id: string;
  type: GeoType;
  name: string;
  /** K 棒標記文字（8 個字以內，越短越好；場邊會談用「+」相連，例：APEC+川習） */
  short: string;
  /** 當地開始日 YYYY-MM-DD */
  start: string;
  /** 當地結束日；單日事件省略 */
  end?: string;
  /** 台股第一個能反應結果的交易日（人工填；休市自動順延） */
  react: string;
  note?: string;
  source?: string;
  /** 有固定開始時刻的事件（例：GTC 主題演講）：ISO 8601 含時區；行事曆改用定時事件＋30 分鐘前提醒 */
  at?: string;
  /** at 是推估的（官方還沒公布）：顯示「預估」，公布後改掉這個旗標 */
  tentative?: boolean;
}

/** 每個日曆年最多幾筆（不含科技大會、財報、戰爭、突發、聽證會、訴訟、升降息、晶片法規）：超過代表清單開始洗版，要先刪再加 */
export const GEO_MAX_PER_YEAR = 10;
/** 科技大會每年最多幾筆（GTC、CES、COMPUTEX、TPCA、SEMICON、OCP 各一，加 GTC 區域場一場，例：2026 GTC DC）：另計，不擠掉政經事件 */
export const GEO_MAX_TECH_PER_YEAR = 7;
/** 戰爭轉折日每年最多幾筆（2026 年俄烏＋美伊同時進行，另計才不會擠掉峰會、選舉） */
export const GEO_MAX_WAR_PER_YEAR = 8;
/** 突發事件每年最多幾筆（事後回補的黑天鵝：九一一、雷曼、COVID 等；2026 黃仁勳辭任、復職）：另計 */
export const GEO_MAX_SHOCK_PER_YEAR = 3;
/** 財報每年最多幾筆（NVIDIA 一季一次）：另計 */
export const GEO_MAX_EARNINGS_PER_YEAR = 4;
/** 聽證會每年最多幾筆（Fed 主席每年 2 輪＋提名，加 NVIDIA／出口管制等臨時場次）：另計，2026 年 5 筆 */
export const GEO_MAX_HEARING_PER_YEAR = 6;
/** 訴訟每年最多幾筆（大型科技股的判決、和解、罰款宣判、指標審判開庭；只放日期確定的）：另計，2026 年 4 筆 */
export const GEO_MAX_COURT_PER_YEAR = 4;
/** Fed 升降息每年最多幾筆（FOMC 一年 8 場，只放利率真的有變的場次）：另計，2026 年 2 筆 */
export const GEO_MAX_FED_PER_YEAR = 8;
/** 晶片法規每年最多幾筆（美國晶片立法、出口管制規則；通過、簽署或否決）：另計 */
export const GEO_MAX_LAW_PER_YEAR = 4;

/**
 * 只在跨市場 K 棒上標記、不進事件列與行事曆的類型：
 * 升降息＝FOMC 決議，事件列與行事曆本來就有「FOMC 利率決議」（schedule.ts），再列一次會重複。
 */
export const GEO_MARKER_ONLY: readonly GeoType[] = ['fed'];
const listed = (e: GeoEvent): boolean => !GEO_MARKER_ONLY.includes(e.type);

export const GEO_EVENTS: GeoEvent[] = [...(geoFile.events as GeoEvent[])].sort((a, b) => a.start.localeCompare(b.start));

export const geoEnd = (e: GeoEvent): string => e.end ?? e.start;

/** 清單檢查：回傳問題文字（空陣列＝沒問題）；測試用，避免手改 JSON 時寫錯 */
export function geoProblems(events: readonly GeoEvent[] = GEO_EVENTS): string[] {
  const out: string[] = [];
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const ids = new Set<string>();
  const perYear = new Map<string, number>();
  const techPerYear = new Map<string, number>();
  const earnPerYear = new Map<string, number>();
  const warPerYear = new Map<string, number>();
  const shockPerYear = new Map<string, number>();
  const hearingPerYear = new Map<string, number>();
  const courtPerYear = new Map<string, number>();
  const fedPerYear = new Map<string, number>();
  const lawPerYear = new Map<string, number>();
  for (const e of events) {
    if (ids.has(e.id)) out.push(`${e.id}：id 重複`);
    ids.add(e.id);
    if (!(e.type in GEO_TYPE_TEXT)) out.push(`${e.id}：type 不明`);
    for (const d of [e.start, e.react, ...(e.end ? [e.end] : [])]) if (!iso.test(d) || Number.isNaN(Date.parse(d))) out.push(`${e.id}：日期格式 ${d}`);
    if (e.end && e.end < e.start) out.push(`${e.id}：end 早於 start`);
    if (e.react < e.start) out.push(`${e.id}：react 早於 start`);
    if (daysBetween(geoEnd(e), e.react) > 5) out.push(`${e.id}：react 離結束日超過 5 天`);
    if (e.at !== undefined) {
      if (Number.isNaN(Date.parse(e.at)) || !/[Zz]|[+-]\d{2}:\d{2}$/.test(e.at)) out.push(`${e.id}：at 要含時區`);
      else if (todayInTaipei(new Date(e.at)) > e.react) out.push(`${e.id}：react 早於台北開始時間`);
    }
    if ([...e.short].length > 8) out.push(`${e.id}：short 超過 8 個字`);
    const y = e.start.slice(0, 4);
    const bucket = e.type === 'tech' ? techPerYear : e.type === 'earnings' ? earnPerYear : e.type === 'war' ? warPerYear : e.type === 'shock' ? shockPerYear : e.type === 'hearing' ? hearingPerYear : e.type === 'court' ? courtPerYear : e.type === 'fed' ? fedPerYear : e.type === 'law' ? lawPerYear : perYear;
    bucket.set(y, (bucket.get(y) ?? 0) + 1);
  }
  for (const [y, n] of perYear) if (n > GEO_MAX_PER_YEAR) out.push(`${y} 年 ${n} 筆，超過上限 ${GEO_MAX_PER_YEAR}`);
  for (const [y, n] of warPerYear) if (n > GEO_MAX_WAR_PER_YEAR) out.push(`${y} 年戰爭 ${n} 筆，超過上限 ${GEO_MAX_WAR_PER_YEAR}`);
  for (const [y, n] of shockPerYear) if (n > GEO_MAX_SHOCK_PER_YEAR) out.push(`${y} 年突發 ${n} 筆，超過上限 ${GEO_MAX_SHOCK_PER_YEAR}`);
  for (const [y, n] of earnPerYear) if (n > GEO_MAX_EARNINGS_PER_YEAR) out.push(`${y} 年財報 ${n} 筆，超過上限 ${GEO_MAX_EARNINGS_PER_YEAR}`);
  for (const [y, n] of hearingPerYear) if (n > GEO_MAX_HEARING_PER_YEAR) out.push(`${y} 年聽證會 ${n} 筆，超過上限 ${GEO_MAX_HEARING_PER_YEAR}`);
  for (const [y, n] of courtPerYear) if (n > GEO_MAX_COURT_PER_YEAR) out.push(`${y} 年訴訟 ${n} 筆，超過上限 ${GEO_MAX_COURT_PER_YEAR}`);
  for (const [y, n] of fedPerYear) if (n > GEO_MAX_FED_PER_YEAR) out.push(`${y} 年升降息 ${n} 筆，超過上限 ${GEO_MAX_FED_PER_YEAR}`);
  for (const [y, n] of lawPerYear) if (n > GEO_MAX_LAW_PER_YEAR) out.push(`${y} 年晶片法規 ${n} 筆，超過上限 ${GEO_MAX_LAW_PER_YEAR}`);
  for (const [y, n] of techPerYear) if (n > GEO_MAX_TECH_PER_YEAR) out.push(`${y} 年科技大會 ${n} 筆，超過上限 ${GEO_MAX_TECH_PER_YEAR}`);
  return out;
}

/** 事件列排序用的時間：有 at 用 at；否則當地開始日的台北 00:00（重大事件多半沒有精確時刻） */
export const geoStartAt = (e: GeoEvent): string => (e.at ? new Date(e.at).toISOString() : new Date(`${e.start}T00:00:00+08:00`).toISOString());

/** 有 at 的事件：台北時間「03/16（二）02:00」，推估的加「預估」；沒有 at＝null */
export function geoAtText(e: Pick<GeoEvent, 'at' | 'tentative'>): string | null {
  if (!e.at) return null;
  const d = new Date(e.at);
  if (Number.isNaN(d.getTime())) return null;
  const day = todayInTaipei(d);
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `台北 ${mdDow(day)}${hm}${e.tentative ? '（預估）' : ''}`;
}

/** 還沒結束、且 days 天內開始的事件（進行中的也算，標「進行中」） */
export function upcomingGeo(now: Date, days: number, events: readonly GeoEvent[] = GEO_EVENTS): GeoEvent[] {
  const today = todayInTaipei(now);
  const until = addDays(today, days);
  return events.filter((e) => listed(e) && geoEndTaipei(e) >= today && e.start <= until);
}

/** 結束日（有 at：美西上午的演講在台北是隔天，用台北日期判斷是否已結束） */
export const geoEndTaipei = (e: GeoEvent): string => (e.at && todayInTaipei(new Date(e.at)) > geoEnd(e) ? todayInTaipei(new Date(e.at)) : geoEnd(e));

/** 過去 days 天內已結束的重大事件（進行中的仍算「接下來」，不在這裡） */
export function recentGeo(now: Date, days: number, events: readonly GeoEvent[] = GEO_EVENTS): GeoEvent[] {
  const today = todayInTaipei(now);
  const from = addDays(today, -days);
  return events.filter((e) => listed(e) && geoEndTaipei(e) < today && geoEndTaipei(e) >= from);
}

/** 倒數文字：進行中／今天／明天／N 天後（以台北日期對當地日期，差一天以內的時差不計） */
export function geoCountdown(e: GeoEvent, now: Date): string {
  const today = todayInTaipei(now);
  // 有 at：以台北日期倒數（GTC 美西上午＝台北隔天凌晨）
  const d = daysBetween(today, e.at ? todayInTaipei(new Date(e.at)) : e.start);
  if (d < 0) return '進行中';
  if (d === 0) return '今天';
  if (d === 1) return '明天';
  return `${d}天後`;
}

const DOW = ['日', '一', '二', '三', '四', '五', '六'];
const mdDow = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}（${DOW[new Date(`${d}T00:00:00Z`).getUTCDay()]}）`;

/** 顯示用：「12/14（一）～12/15（二）」或「11/03（二）」 */
export function geoWhenText(e: GeoEvent): string {
  return e.end && e.end !== e.start ? `${mdDow(e.start)}～${mdDow(e.end)}` : mdDow(e.start);
}

/** 圖例用短日期：「11/18–19」「9/23–25」「12/30–1/2」「11/3」 */
export function geoSpanText(e: GeoEvent): string {
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  if (!e.end || e.end === e.start) return md(e.start);
  return e.end.slice(0, 7) === e.start.slice(0, 7) ? `${md(e.start)}–${Number(e.end.slice(8, 10))}` : `${md(e.start)}–${md(e.end)}`;
}

/**
 * 反應日 → 當天的事件。react 當天或之後第一個台股交易日；
 * 還沒到（react 晚於最新一根）或早於台股資料起點的不標。
 */
export function geoByReactionDay(twDates: readonly string[], events: readonly GeoEvent[] = GEO_EVENTS): Map<string, GeoEvent[]> {
  const out = new Map<string, GeoEvent[]>();
  const first = twDates[0];
  if (first === undefined) return out;
  for (const e of events) {
    if (e.react < first) continue;
    let lo = 0;
    let hi = twDates.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (twDates[mid]! >= e.react) {
        ans = mid;
        hi = mid - 1;
      } else lo = mid + 1;
    }
    if (ans === -1) continue;
    const d = twDates[ans]!;
    out.set(d, [...(out.get(d) ?? []), e]);
  }
  return out;
}

export interface GeoReaction {
  event: GeoEvent;
  /** 反應日（實際標在哪一根）；還沒到＝null */
  day: string | null;
  /** 反應日收盤對前一個交易日收盤，% */
  dayPct: number | null;
  /** 反應日收盤起算，之後第 5／20 個交易日收盤的漲跌，%；資料還不夠＝null */
  after5: number | null;
  after20: number | null;
}

/**
 * 事件一覽表用：每個事件的台股反應（加權日 K：[日期, 開, 高, 低, 收]）。
 * 只是把數字列出來對照，不是回測：樣本十來筆、每次背景不同，不做平均與勝率。
 */
export function geoReactions(twBars: readonly (readonly [string, number, number, number, number])[], events: readonly GeoEvent[] = GEO_EVENTS): GeoReaction[] {
  const dates = twBars.map((b) => b[0]);
  const idx = new Map(dates.map((d, i) => [d, i]));
  const dayOf = new Map<string, string>();
  for (const [day, evs] of geoByReactionDay(dates, events)) for (const e of evs) dayOf.set(e.id, day);
  const pct = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined || b === 0 ? null : (a / b - 1) * 100);
  return events.map((event) => {
    const day = dayOf.get(event.id) ?? null;
    const i = day === null ? undefined : idx.get(day);
    if (day === null || i === undefined) return { event, day: null, dayPct: null, after5: null, after20: null };
    const c = twBars[i]![4];
    return { event, day, dayPct: pct(c, twBars[i - 1]?.[4]), after5: pct(twBars[i + 5]?.[4], c), after20: pct(twBars[i + 20]?.[4], c) };
  });
}
