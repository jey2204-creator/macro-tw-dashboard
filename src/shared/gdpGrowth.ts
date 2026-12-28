import type { Point } from './timeseries';

/**
 * 美國實質 GDP 成長（政策利率面板第五格「GDP 成長率」與讀數列用；參考、不計分）
 * - FRED A191RL1Q225SBEA 是「年化季增率」（SAAR），日期＝季度起始日；單季 2020 會到 −28%／+35%，畫圖會把刻度撐爆
 *   → 圖上 Y 軸限制在 ±GDP_CLAMP %（超出的季度畫到窗格邊，真實數字看讀數列）
 * - 另用連續四季複利換算「年增率」：∏(1 + q/100)^(1/4) − 1，與 BEA 公布的年增率（A191RO1Q156NBEA）差在 0.1pp 內（四捨五入）
 * - GDPNow（Atlanta Fed）是「當季」年化季增的即時估計，日期同為季度起始日；配上前三季實際值換算成推估年增
 */

/** 第五格「GDP 成長率」Y 軸上下限（%）：1950～80 年代單季 ±8～10% 仍看得到，2020 的 −28%／+35% 截掉 */
export const GDP_CLAMP = 10;

/** 季度起始日 → 「26Q3」 */
export function quarterLabel(date: string): string {
  const m = Number(date.slice(5, 7));
  return `${date.slice(2, 4)}Q${Math.floor((m - 1) / 3) + 1}`;
}

/** 下一季的起始日（2026-10-01 → 2027-01-01） */
export function nextQuarter(date: string): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  return m >= 10 ? `${y + 1}-01-01` : `${y}-${String(m + 3).padStart(2, '0')}-01`;
}

const quarterFactor = (saar: number) => Math.pow(1 + saar / 100, 0.25);

/** 年化季增序列 → 年增率序列（需要連續四季；中間缺季就跳過） */
export function gdpYoy(saar: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 3; i < saar.length; i++) {
    let ok = true;
    for (let k = i - 2; k <= i; k++) if (nextQuarter(saar[k - 1]![0]) !== saar[k]![0]) ok = false;
    if (!ok) continue;
    let f = 1;
    for (let k = i - 3; k <= i; k++) f *= quarterFactor(saar[k]![1]);
    out.push([saar[i]![0], Math.round((f - 1) * 1000) / 10]);
  }
  return out;
}

export interface GdpNowcast {
  /** 所估計的季度起始日 */
  date: string;
  /** GDPNow 年化季增 */
  saar: number;
  /** 配上前三季實際值的推估年增；前三季不齊就是 null */
  yoy: number | null;
}

/** 最新一筆 GDPNow，只在它估的季度還沒有實際值時才回傳 */
export function gdpNowcast(saar: readonly Point[], now: readonly Point[]): GdpNowcast | null {
  const last = now.at(-1);
  const lastActual = saar.at(-1);
  if (!last || !lastActual || last[0] <= lastActual[0]) return null;
  let yoy: number | null = null;
  if (saar.length >= 3 && nextQuarter(lastActual[0]) === last[0]) {
    const prev = saar.slice(-3);
    if (nextQuarter(prev[0]![0]) === prev[1]![0] && nextQuarter(prev[1]![0]) === prev[2]![0]) {
      let f = quarterFactor(last[1]);
      for (const p of prev) f *= quarterFactor(p[1]);
      yoy = Math.round((f - 1) * 1000) / 10;
    }
  }
  return { date: last[0], saar: Math.round(last[1] * 10) / 10, yoy };
}

/** 10Y − 2Y 判讀：< 0 倒掛（歷來衰退前常見，但領先 6～24 個月、不準時） */
export function curveText(spread: number): string {
  return spread < 0 ? '倒掛' : spread < 0.5 ? '偏平' : '正斜率';
}

export interface GdpSize {
  /** 季度起始日 */
  date: string;
  /** 兆美元 (年化); 實質為 2017 年物價 */
  nominal: number;
  real: number;
  /** 年增 (%); 前一年同季沒資料為 null */
  nominalYoy: number | null;
  realYoy: number | null;
  /** 名目年增 − 實質年增 (百分點) ≈ 物價漲幅 */
  gap: number | null;
}

/** 名目、實質 GDP 規模 (輸入為十億美元), 只取兩者都有的季度 */
export function gdpSizes(nominal: readonly Point[], real: readonly Point[]): GdpSize[] {
  const n = new Map(nominal);
  const r = new Map(real);
  return real.flatMap(([d, rv]) => {
    const nv = n.get(d);
    if (nv === undefined) return [];
    const prev = `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
    const n0 = n.get(prev);
    const r0 = r.get(prev);
    const nominalYoy = n0 ? (nv / n0 - 1) * 100 : null;
    const realYoy = r0 ? (rv / r0 - 1) * 100 : null;
    return [{ date: d, nominal: nv / 1000, real: rv / 1000, nominalYoy, realYoy, gap: nominalYoy !== null && realYoy !== null ? nominalYoy - realYoy : null }];
  });
}

export interface DebtShare {
  /** 季度起始日 (債務為該季季底餘額) */
  date: string;
  /** 聯邦債務總額 (兆美元) */
  total: number;
  /** 總額占同季名目 GDP (%) */
  pct: number;
  /** 公眾持有占同季名目 GDP (%); 沒資料為 null */
  publicPct: number | null;
}

/** 聯邦債務 (百萬美元) ÷ 同一季名目 GDP (十億美元, 年化); 只取兩者都有的季度 */
export function debtShares(total: readonly Point[], held: readonly Point[], nominal: readonly Point[]): DebtShare[] {
  const n = new Map(nominal);
  const h = new Map(held);
  return total.flatMap(([d, v]) => {
    const g = n.get(d);
    if (!g) return [];
    const p = h.get(d);
    return [{ date: d, total: v / 1_000_000, pct: v / g / 10, publicPct: p === undefined ? null : p / g / 10 }];
  });
}

export interface MoneyGrowth {
  /** 月份起始日 */
  date: string;
  /** M2 (兆美元) */
  m2: number;
  /** M2 年增 (%) */
  yoy: number;
}

/** M2 (月, 十億美元) → 年增; 前一年同月沒資料就跳過 */
export function moneyGrowth(m2: readonly Point[]): MoneyGrowth[] {
  const byDate = new Map(m2);
  return m2.flatMap(([d, v]) => {
    const p = byDate.get(`${Number(d.slice(0, 4)) - 1}${d.slice(4)}`);
    return p ? [{ date: d, m2: v / 1000, yoy: (v / p - 1) * 100 }] : [];
  });
}

/** M2 年增 − 名目 GDP 年增在 ±2 個百分點內＝大致同步 (粗略門檻, 沒有回測) */
export const MONEY_GAP = 2;
export const moneyGapText = (gap: number): string => (gap >= MONEY_GAP ? '錢比經濟快' : gap <= -MONEY_GAP ? '錢比經濟慢' : '大致同步');
