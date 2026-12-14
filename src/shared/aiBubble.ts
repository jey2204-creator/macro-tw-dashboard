import capexFile from '../../config/ai-capex.json';
import { addDays } from './dates';
import { HY_WARN, HY_WIDEN_20D } from './usRisk';
import { valueAtOrBefore, type Point } from './timeseries';

/**
 * AI 泡沫觸發檢查表（參考面板，不計分）
 * 拿 2000 年網路泡沫破裂前後的五個條件對照現在：
 * ① Fed 升息循環 ② 美債 10Y ③ 雲端業者資本支出指引（人工，config/ai-capex.json）
 * ④ 信用市場（高收益債利差，資本支出越來越靠發債） ⑤ 估值與集中度（CAPE、等權重 RSP ÷ SPY）
 * 每列一盞燈（綠＝不像 2000、橘＝開始像、紅＝像 2000 破裂前），紅 2 分、橘 1 分，加總對照 1997–98／1999／2000 年初。
 * 2000 欄位一律由同一組序列在 2000-03-10（Nasdaq 收盤高點）取值；序列沒涵蓋就寫「—」。
 */

export type Lamp = 'green' | 'yellowred' | 'red';
export type CapexChange = 'up' | 'hold' | 'down';
export type CapexReason = 'supply' | 'demand';

export interface CapexCompany {
  name: string;
  guide: string;
  change: CapexChange;
  reason?: CapexReason;
  detail: string;
  source: string;
}

export interface CapexFile {
  season: string;
  asOf: string;
  nextUpdate: string;
  companies: CapexCompany[];
}

export const AI_CAPEX = capexFile as unknown as CapexFile;

/** 2000 年對照日：Nasdaq 收盤高點 5,048.62 */
export const REF_2000 = '2000-03-10';

export const FED_RED = 4.5;
export const TEN_RED = 5;
export const TEN_WARN = 4.5;
export const TEN_JUMP_RED = 0.3;
export const TEN_JUMP_WARN = 0.5;
/** 紅燈沿用「美股風險溫度」信用燈的警戒門檻（≥ 5% 或 20 日擴大 ≥ 1pp），兩個面板說法一致 */
export const HY_RED = HY_WARN;
export const HY_WIDEN_RED = HY_WIDEN_20D;
export const HY_WIN_RED = 20;
export const HY_WIDEN_WARN = 0.5;
export const CAPE_RED = 40;
export const CAPE_WARN = 35;
export const BREADTH_DROP = -5;
/** 60 個交易日 ≈ 3 個月；廣度看 120 個交易日 ≈ 半年 */
export const WIN = 60;
export const BREADTH_WIN = 120;

export const LAMP_COLOR: Record<Lamp, string> = { green: '--lamp-green', yellowred: '--lamp-yellowred', red: '--lamp-red' };
export const LAMP_TEXT: Record<Lamp, string> = { green: '不像 2000', yellowred: '開始像', red: '像 2000 破裂前' };
const POINTS: Record<Lamp, number> = { green: 0, yellowred: 1, red: 2 };

export interface CheckRow {
  key: 'fed' | 'ten' | 'capex' | 'credit' | 'valuation';
  icon: string;
  label: string;
  lamp: Lamp | null;
  /** 現在讀數 */
  now: string;
  /** 2000-03 的同一個讀數 */
  then: string;
  /** 判讀一句話 */
  why: string;
  asOf: string | null;
}

export interface Stage {
  score: number;
  max: number;
  /** 有燈的列數 */
  lit: number;
  label: string;
  like: string;
  burst: boolean;
}

export interface AiBubbleInput {
  fed: readonly Point[];
  fedLegacy: readonly Point[];
  us10y: readonly Point[];
  hyOas: readonly Point[];
  cape: readonly Point[];
  rsp: readonly Point[];
  spy: readonly Point[];
  capex?: CapexFile;
}

const f2 = (v: number) => v.toFixed(2);
const sg = (v: number, d: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(d)}`;

/** n 個資料點之前（含今天算第 0 個）；不夠長回傳 null */
function back(pts: readonly Point[], n: number): Point | null {
  return pts.length > n ? pts[pts.length - 1 - n]! : null;
}

export function fedRow(fed: readonly Point[], fedLegacy: readonly Point[]): CheckRow {
  const last = fed.at(-1) ?? null;
  const then = valueAtOrBefore(fedLegacy, REF_2000);
  const base = { key: 'fed' as const, icon: '🏦', label: 'Fed 升息循環', then: then ? `${f2(then[1])}%（之後再升到 6.5%）` : '—' };
  if (!last) return { ...base, lamp: null, now: '—', why: '資料載入中或缺資料', asOf: null };
  const ago = valueAtOrBefore(fed, addDays(last[0], -182));
  const chg = ago ? last[1] - ago[1] : 0;
  const lamp: Lamp = chg > 0 && last[1] >= FED_RED ? 'red' : chg > 0 ? 'yellowred' : 'green';
  const why =
    lamp === 'red'
      ? `還在升、而且到 ${FED_RED}% 以上：和 1999–2000 年一樣，資金成本一路墊高`
      : lamp === 'yellowred'
        ? `半年內升息（${sg(chg, 2)}pp），還沒到 ${FED_RED}%：2000 年泡沫就是在升息途中破掉`
        : chg < 0
          ? '降息中：先分辨是不是衰退型降息（2001 年降 11 次，股市照跌），看政策利率面板的「降息性質判定」'
          : '半年內沒升息';
  return { ...base, lamp, now: `${f2(last[1])}%（目標區間上緣；半年 ${sg(chg, 2)}pp）`, why, asOf: last[0] };
}

export function tenRow(us10y: readonly Point[]): CheckRow {
  const last = us10y.at(-1) ?? null;
  const then = valueAtOrBefore(us10y, REF_2000);
  const base = { key: 'ten' as const, icon: '📈', label: '美債 10Y', then: then ? `${f2(then[1])}%（2000-01 最高 6.79%）` : '—' };
  if (!last) return { ...base, lamp: null, now: '—', why: '資料載入中或缺資料', asOf: null };
  const ago = back(us10y, WIN);
  const chg = ago ? last[1] - ago[1] : 0;
  const lamp: Lamp =
    last[1] >= TEN_RED && chg >= TEN_JUMP_RED ? 'red' : last[1] >= TEN_WARN || chg >= TEN_JUMP_WARN ? 'yellowred' : 'green';
  const why =
    lamp === 'red'
      ? `${TEN_RED}% 以上而且 3 個月還在往上跳：成長股的折現率持續墊高`
      : lamp === 'yellowred'
        ? last[1] >= TEN_WARN
          ? `站在 ${TEN_WARN}% 以上的高檔：高本益比股票的評價壓力大，但 3 個月沒有急升`
          : `3 個月急升 ${sg(chg, 2)}pp`
        : `低於 ${TEN_WARN}%、沒有急升`;
  return { ...base, lamp, now: `${f2(last[1])}%（3 個月 ${sg(chg, 2)}pp）`, why, asOf: last[0] };
}

export function capexRow(capex: CapexFile): CheckRow {
  const cuts = capex.companies.filter((c) => c.change === 'down');
  const demand = cuts.filter((c) => c.reason === 'demand');
  const ups = capex.companies.filter((c) => c.change === 'up').length;
  const holds = capex.companies.filter((c) => c.change === 'hold').length;
  const lamp: Lamp = demand.length >= 2 ? 'red' : cuts.length > 0 ? 'yellowred' : 'green';
  const why =
    lamp === 'red'
      ? `${demand.map((c) => c.name).join('、')} 因需求下修：這就是 2000 年供應鏈訂單蒸發的起點，台股影響最大`
      : demand.length === 1
        ? `${demand[0]!.name} 因需求下修：第一家出現，下一季要看有沒有第二家`
        : cuts.length > 0
          ? `${cuts.map((c) => c.name).join('、')} 下修，但屬供給延遲（產能晚到），不是需求轉弱；下一季看延後的產能有沒有補回`
          : '四家都沒下修：供應鏈訂單還在擴張';
  return {
    key: 'capex',
    icon: '🏗️',
    label: '雲端資本支出指引',
    lamp,
    now: `${capex.season}：上修 ${ups}、維持 ${holds}、下修 ${cuts.length}`,
    then: '2000 下半年起電信業砍資本支出 → Cisco 與零組件供應鏈訂單崩跌',
    why,
    asOf: capex.asOf,
  };
}

export function creditRow(hy: readonly Point[]): CheckRow {
  const last = hy.at(-1) ?? null;
  const base = { key: 'credit' as const, icon: '💳', label: '信用市場（高收益債利差）', then: '—（序列 2023 年起）' };
  if (!last) return { ...base, lamp: null, now: '—', why: '資料載入中或缺資料', asOf: null };
  const a60 = back(hy, WIN);
  const a20 = back(hy, HY_WIN_RED);
  const chg = a60 ? last[1] - a60[1] : 0;
  const chg20 = a20 ? last[1] - a20[1] : 0;
  const lamp: Lamp = last[1] >= HY_RED || chg20 >= HY_WIDEN_RED ? 'red' : chg >= HY_WIDEN_WARN ? 'yellowred' : 'green';
  const why =
    lamp === 'red'
      ? last[1] >= HY_RED
        ? `利差到 ${HY_RED}% 以上：靠發債蓋機房的資金明顯變貴、變難借`
        : `1 個月急擴 ${sg(chg20, 2)}pp：市場在快速去槓桿`
      : lamp === 'yellowred'
        ? `水位還低（< ${HY_RED}%），但 3 個月擴大 ${sg(chg, 2)}pp：市場開始對借錢的公司要求更多補償`
        : '利差低、沒有擴大：發債還借得到錢';
  return { ...base, lamp, now: `${f2(last[1])}%（1 個月 ${sg(chg20, 2)}pp、3 個月 ${sg(chg, 2)}pp）`, why, asOf: last[0] };
}

export function valuationRow(cape: readonly Point[], rsp: readonly Point[], spy: readonly Point[]): CheckRow {
  const last = cape.at(-1) ?? null;
  const then = valueAtOrBefore(cape, REF_2000);
  const base = { key: 'valuation' as const, icon: '🫧', label: '估值與集中度', then: then ? `CAPE ${then[1].toFixed(1)}（1999-12 史上最高 44.2）` : '—' };
  if (!last) return { ...base, lamp: null, now: '—', why: '資料載入中或缺資料', asOf: null };
  // RSP ÷ SPY：等權重相對市值權重；下跌＝漲勢集中在少數大型股
  const spyMap = new Map(spy);
  const ratio: Point[] = rsp.flatMap(([d, v]) => {
    const s = spyMap.get(d);
    return s && s > 0 ? [[d, v / s] as Point] : [];
  });
  const r1 = ratio.at(-1);
  const r0 = back(ratio, BREADTH_WIN);
  const bChg = r1 && r0 ? (r1[1] / r0[1] - 1) * 100 : null;
  const narrow = bChg !== null && bChg <= BREADTH_DROP;
  const lamp: Lamp = last[1] >= CAPE_RED && narrow ? 'red' : last[1] >= CAPE_WARN || narrow ? 'yellowred' : 'green';
  const breadthText = bChg === null ? '' : `；等權重 ÷ 市值權重 半年 ${sg(bChg, 1)}%`;
  const why =
    lamp === 'red'
      ? `CAPE ${CAPE_RED} 以上、漲勢又集中在少數大型股：1999 年末段的樣子`
      : lamp === 'yellowred'
        ? last[1] >= CAPE_WARN
          ? `CAPE ${CAPE_WARN} 以上（歷史前幾 % 的貴）${narrow ? '，漲勢也越來越集中' : bChg !== null && bChg > 0 ? '，但漲勢有擴散到中小型股（不像 1999 年末）' : ''}`
          : '估值沒到極端，但漲勢越來越集中在少數大型股'
        : '估值沒到極端、漲勢沒有過度集中';
  return { ...base, lamp, now: `CAPE ${last[1].toFixed(1)}${breadthText}`, why, asOf: last[0] };
}

export function stageOf(rows: readonly CheckRow[]): Stage {
  const litRows = rows.filter((r) => r.lamp !== null);
  const score = litRows.reduce((s, r) => s + POINTS[r.lamp!], 0);
  const max = litRows.length * 2;
  const burst = rows.some((r) => r.key === 'capex' && r.lamp === 'red');
  if (burst) return { score, max, lit: litRows.length, label: '破裂訊號', like: '像 2000 年下半年（供應鏈砍單）', burst };
  if (score >= 6) return { score, max, lit: litRows.length, label: '頂部風險', like: '像 2000 年初', burst };
  if (score >= 3) return { score, max, lit: litRows.length, label: '過熱期', like: '像 1999 年', burst };
  return { score, max, lit: litRows.length, label: '擴張期', like: '像 1997–98 年', burst };
}

export function analyzeAiBubble(inp: AiBubbleInput): { rows: CheckRow[]; stage: Stage } {
  const rows = [
    fedRow(inp.fed, inp.fedLegacy),
    tenRow(inp.us10y),
    capexRow(inp.capex ?? AI_CAPEX),
    creditRow(inp.hyOas),
    valuationRow(inp.cape, inp.rsp, inp.spy),
  ];
  return { rows, stage: stageOf(rows) };
}
