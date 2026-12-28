import type { Category, Frequency } from './types';

/**
 * 指標註冊表 —— 整個專案唯一的指標設定來源。
 * 新增指標：在 INDICATORS 加一筆設定即可，抓取腳本與 UI 會自動處理。
 */

export type SourceSpec =
  | { provider: 'yahoo'; symbol: string }
  /** Yahoo 還原股價（除權息還原，用 adjclose 等比例縮放開高低收；每次整批重抓，因為每次除息都會改寫歷史） */
  | { provider: 'yahoo_adj'; symbol: string }
  /** 上海航交所 SCFI 綜合指數（官方免費只給最新兩期；歷史種子見 data/scfi-seed.json；scripts/fetch-data/sources/sse.ts） */
  | { provider: 'sse'; symbol: 'SCFI' }
  /** FinMind 台股月營收（TaiwanStockMonthRevenue，2002 起；scripts/fetch-data/sources/finmindRevenue.ts） */
  | { provider: 'finmind_rev'; symbol: string }
  | { provider: 'fred'; symbol: string }
  | { provider: 'tpex'; symbol: 'TPEX_INDEX' }
  | { provider: 'twse'; symbol: 'TAIEX' }
  | { provider: 'taifex'; symbol: 'TXF_FOREIGN_OI' | 'MXF_RETAIL_OI' | 'TXO_FOREIGN_NET' | 'TX_TOP10_SPECIFIC' }
  | { provider: 'naver_kr'; symbol: 'KOSPI_FOREIGN' }
  /** 台灣官方總經（政府資料開放平台；scripts/fetch-data/sources/twGov.ts） */
  | { provider: 'tw_gov'; symbol: 'NDC_SIGNAL' | 'NDC_PMI' | 'MOF_EXPORTS' | 'MOEA_ORDERS' | 'CBC_M1B_M2' | 'CBC_GOV10Y' }
  /** 證交所「證券市場統計概要」月報的大盤本益比、股價淨值比、殖利率（scripts/fetch-data/sources/twseValuation.ts） */
  | { provider: 'twse_val'; symbol: 'PE' | 'PB' | 'DY' }
  /** MSCI 台灣指數 factsheet 的預估本益比（scripts/fetch-data/sources/msciFactsheet.ts） */
  | { provider: 'msci_tw'; symbol: 'FWD_PE' | 'FWD_EPS' }
  /** multpl.com 的 Shiller S&P 500 月資料（本益比、月均價、CAPE；scripts/fetch-data/sources/multpl.ts） */
  | { provider: 'multpl'; symbol: 'SP500_PE' | 'SP500_PRICE' | 'SHILLER_PE' }
  /** FactSet Insight 週報的 S&P 500 預估本益比（scripts/fetch-data/sources/factset.ts） */
  | { provider: 'factset'; symbol: 'SP500_FWD_PE' }
  /** 日經平均プロフィル的日次投資指標：預估 PER、PBR、殖利率（加重平均／指數基準；scripts/fetch-data/sources/nikkei.ts） */
  | { provider: 'nikkei'; symbol: 'PER_INDEX' | 'PER_WEIGHTED' | 'PBR_INDEX' | 'PBR_WEIGHTED' | 'DY_INDEX' }
  /** 韓國銀行 ECOS Open API：KOSPI 本益比、殖利率（KRX 月底值）、韓國 10 年期公債（月均）（scripts/fetch-data/sources/ecos.ts） */
  | { provider: 'ecos'; symbol: 'KOSPI_PER' | 'KOSPI_DY' | 'KTB10Y' }
  /** KOSIS 國家統計入口網轉載的 KRX「코스피 주가순자산비율」月資料（scripts/fetch-data/sources/kosis.ts） */
  | { provider: 'kosis'; symbol: 'KOSPI_PBR' }
  /** MSCI 韓國指數 factsheet 的預估本益比、近 12 月本益比、淨值比（與 msci_tw 同一個解析器） */
  | { provider: 'msci_kr'; symbol: 'FWD_PE' | 'PE' | 'PBV' }
  /** 櫃買中心上櫃每日收盤行情推算的漲跌家數（scripts/fetch-data/sources/tpexBreadth.ts） */
  | { provider: 'tpex_breadth'; symbol: 'LIMIT_UP' | 'LIMIT_DOWN' | 'ADVANCE' | 'DECLINE' }
  | {
      provider: 'twse_chips';
      symbol:
        | 'FOREIGN'
        | 'TRUST'
        | 'DEALER'
        | 'MARGIN'
        | 'MARGIN_BALANCE'
        | 'MARGIN_RATIO'
        | 'MARGIN_ETF_MV'
        | 'MARGIN_ETF_LOTS'
        | 'MARGIN_STOCK_LOTS'
        | 'LIMIT_UP'
        | 'LIMIT_DOWN'
        | 'ADVANCE'
        | 'DECLINE'
        | 'SBL_SELL_BAL'
        | 'SBL_SELL'
        | 'SBL_RETURN'
        | 'SBL_LEND_BAL'
        | 'SBL_LEND'
        | 'SBL_LEND_RET';
    };

/** 原始資料 → 顯示用數列的轉換 */
export type Transform =
  | 'none'
  | 'yoy' // 年增率 %（月資料，與 12 期前比較）
  | 'diff'; // 與前期差值（非農就業：千人）

export type SignalRule =
  /** 股價指數趨勢：收盤 vs MA60、MA60 斜率、收盤 vs MA240 */
  | { kind: 'trend' }
  /** N 期變化：上升代表對台股不利（殖利率、美元、台幣貶值、油價） */
  | {
      kind: 'risingIsBearish';
      lookback: number;
      mode: 'abs' | 'pct';
      /** 變化 ≥ bearAt → 偏空 */
      bearAt: number;
      /** 變化 ≤ bullAt → 偏多（null = 不會判為偏多） */
      bullAt: number | null;
    }
  /** 殖利率曲線：倒掛（< 0）→ 偏空 */
  | { kind: 'curve' }
  /** 政策利率：與 lookbackDays 前比較，降息 → 偏多，升息 → 偏空 */
  | { kind: 'policyRate'; lookbackDays: number }
  /** 通膨年增率趨勢：與 lookback 期前比較 */
  | { kind: 'inflationTrend'; lookback: number; threshold: number }
  /** 失業率 Sahm 法則；bullBelow=null 表示不判偏多（落後指標） */
  | { kind: 'sahm'; bullBelow: number | null }
  /** 非農就業 3 個月平均新增（千人）；bullAt=null 表示不判偏多 */
  | { kind: 'payrolls'; bullAt: number | null; bearAt: number }
  /** 經濟成長率（年化季增 %） */
  | { kind: 'growth'; bullAt: number; bearAt: number }
  /** 僅供參考：不判多空，只顯示近期累計（台股籌碼，待回測驗證） */
  | { kind: 'info' };

/** 數值分區（例如景氣燈號 9–16 藍燈） */
export interface Zone {
  /** 上限（不含）：取第一個 value < max 的區間 */
  max: number;
  label: string;
  /** 區間顏色（CSS 變數名，例如 '--lamp-red'）；只有景氣燈號這類有官方顏色的分區才設定 */
  color?: string;
}

/** 數值所在的區間 */
export function zoneAt(zones: readonly Zone[] | undefined, v: number): Zone | undefined {
  return zones?.find((z) => v < z.max);
}

/** 有顏色的分區（景氣燈號）；沒有顏色就回傳 undefined，圖表維持原樣 */
export function coloredZones(def: Pick<IndicatorDef, 'zones'>): Zone[] | undefined {
  return def.zones?.some((z) => z.color) ? def.zones : undefined;
}

export interface IndicatorDef {
  id: string;
  name: string;
  /** 小螢幕使用的短名稱 */
  short: string;
  /** 列表短名下方的一行中文說明（縮寫是什麼、看什麼），省略則不顯示 */
  subtitle?: string;
  category: Category;
  frequency: Frequency;
  /** 顯示單位 */
  unit: '%' | 'pp' | 'pt' | '分' | '倍' | 'USD' | 'TWD' | 'KRW' | 'JPY' | 'k' | '口' | '億' | '家' | '萬張';
  decimals: number;
  /** 依優先順序排列；第一個失敗會嘗試下一個 */
  sources: SourceSpec[];
  transform: Transform;
  /** 是否為市場型（有日變化、可畫 K 線） */
  market: boolean;
  /** 利率類：變化以 bp 顯示 */
  changeInBp?: boolean;
  rule: SignalRule;
  /** 綜合判斷權重（0 = 僅顯示不計分） */
  weight: number;
  /** 超過此天數未更新 → 視為過時，不納入綜合判斷 */
  maxAgeDays: number;
  /** 一句話說明此指標與台股的關係 */
  note: string;
  /** 只抓取不單獨顯示（例如 Fed 目標區間下緣） */
  hidden?: boolean;
  /** 搭配顯示的另一個指標（Fed 區間下緣） */
  pairId?: string;
  /** 不另外抓取，沿用此指標的資料（再套用 transform） */
  derivedFrom?: string;
  /** 每日流量型（買賣超、增減）：近期方向看「N 日累計」 */
  flow?: boolean;
  /** 數值本身是變化量（例如預估 EPS 月變化）：正值加「+」號 */
  signedValue?: boolean;
  /** 圖表型式（非市場型預設依 transform 決定） */
  chart?: 'line' | 'histogram';
  /** 圖表參考線（例如融資維持率 130%／140%／170%） */
  refLines?: { value: number; label: string }[];
  /** 依數值分區的說明（由低到高，取第一個 value < max 的區間）；有 color 的區間在圖上畫色帶、線段與圖例依區間上色 */
  zones?: Zone[];
  /** 數值越大越偏空（跌停、下跌家數）：漲跌顏色反轉，用空方色 */
  bearish?: boolean;
  /** 依據文字加上「目前區間連續幾期」（景氣燈號「紅燈（連 9 個月）」；需搭配 zones） */
  zoneStreak?: boolean;
  /** 參考型指標也在列上顯示依據小字（手機看不到 hover） */
  rowReason?: boolean;
  /** 參考型指標的規則說明（已回測者寫結論；預設「待回測驗證」） */
  infoRule?: string;
  /** 圖表上方另開一格對照（月底收盤，同一時間軸），例如景氣燈號對照加權指數 */
  companion?: { id: string; label: string };
}

/** 依多空語意決定顏色 class：一般指標上升＝up；bearish 指標上升＝down（隨紅漲綠跌設定切換） */
export function toneClass(def: Pick<IndicatorDef, 'bearish'>, dir: 'up' | 'down' | 'flat' | ''): 'up' | 'down' | '' {
  if (dir !== 'up' && dir !== 'down') return '';
  if (!def.bearish) return dir;
  return dir === 'up' ? 'down' : 'up';
}

export const CATEGORY_LABEL: Record<Category, string> = {
  rates: '美債利率',
  fx: '美元／匯率',
  energy: '能源',
  commodity: '原物料',
  macro: '美國總經',
  tw_macro: '台灣景氣',
  us_equity: '美股',
  asia_equity: '亞股',
  tw_equity: '台股',
  tw_chips: '台股籌碼',
};

/** 台灣景氣指標的規則說明（2026-10 回測：加進綜合分數沒有增量） */
const TW_INFO_RULE = '僅供參考，不判多空、不計分（2026-10 回測：加進綜合分數沒有增量）';

export const CATEGORY_ORDER: Category[] = ['tw_equity', 'tw_chips', 'us_equity', 'asia_equity', 'rates', 'fx', 'energy', 'commodity', 'macro', 'tw_macro'];

/**
 * 權重與規則依 2010–2026 回測審查後調整（2026-10，scripts/fetch-data/backtest.ts）：
 *  - 利率與通膨（2Y、10Y、核心 CPI、Fed）前後兩段皆穩定有效 → 權重 1
 *  - 股價趨勢對未來 60 日幾乎無預測力 → 權重 0.25–0.5，且需三項一致才判多空
 *  - 失業率、非農為落後指標 → 不判偏多，權重 0.5
 *  - 利差、油價觸發樣本太少 → 權重 0（僅供參考）
 */
export const INDICATORS: IndicatorDef[] = [
  // ── 美債利率 ───────────────────────────────
  {
    id: 'us2y', name: '美國 2 年期公債殖利率', short: '美債2Y', category: 'rates', frequency: 'daily',
    subtitle: '美債2年殖利率｜Fed 預期',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'DGS2' }], transform: 'none',
    market: true, changeInBp: true,
    rule: { kind: 'risingIsBearish', lookback: 20, mode: 'abs', bearAt: 0.2, bullAt: -0.2 },
    weight: 1, maxAgeDays: 7, note: '反映 Fed 政策預期；快速上升代表緊縮預期升溫',
  },
  {
    id: 'us10y', name: '美國 10 年期公債殖利率', short: '美債10Y', category: 'rates', frequency: 'daily',
    subtitle: '美債10年殖利率｜定價錨',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'DGS10' }], transform: 'none',
    market: true, changeInBp: true,
    rule: { kind: 'risingIsBearish', lookback: 20, mode: 'abs', bearAt: 0.2, bullAt: -0.2 },
    weight: 1, maxAgeDays: 7, note: '全球資產定價錨；急升壓抑科技股評價',
  },
  // 台灣 10 年期公債（央行「資本市場利率」月資料，約晚 1.5 個月）：台股估值面板的股債利差用，不單獨顯示
  {
    id: 'tw10y', name: '台灣 10 年期公債殖利率（次級市場，月）', short: '台債10Y', category: 'rates', frequency: 'monthly',
    unit: '%', decimals: 2, sources: [{ provider: 'tw_gov', symbol: 'CBC_GOV10Y' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 110, hidden: true,
    note: '央行資本市場利率：十年期政府公債次級市場利率（月）。台股估值面板的股債利差用，不計分',
  },
  // 日本 10 年期公債殖利率（OECD 月資料，FRED 轉載）：日股估值面板的股債利差用，不單獨顯示
  {
    id: 'jp10y', name: '日本 10 年期公債殖利率（月均）', short: '日債10Y', category: 'rates', frequency: 'monthly',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'IRLTLT01JPM156N' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 110, hidden: true,
    note: '日本 10 年期公債殖利率月平均（OECD／FRED）。日股估值面板的股債利差用，不計分',
  },
  // 韓國 10 年期公債殖利率（韓國銀行 ECOS 市場利率月平均）：韓股估值面板的股債利差用，不單獨顯示
  {
    id: 'kr10y', name: '韓國 10 年期公債殖利率（月均）', short: '韓債10Y', category: 'rates', frequency: 'monthly',
    unit: '%', decimals: 2, sources: [{ provider: 'ecos', symbol: 'KTB10Y' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, hidden: true,
    note: '韓國 10 年期國庫債券殖利率月平均（韓國銀行 ECOS，2000 年 10 月起）。韓股估值面板的股債利差用，不計分',
  },
  {
    id: 'spread', name: '10Y−2Y 利差', short: '10Y-2Y', category: 'rates', frequency: 'daily',
    subtitle: '10年減2年利差｜倒掛＝衰退',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'T10Y2Y' }], transform: 'none',
    market: true, changeInBp: true, rule: { kind: 'curve' },
    weight: 0, maxAgeDays: 7, note: '負值＝殖利率曲線倒掛，常領先景氣衰退；回測觸發樣本太少，僅供參考不計分',
  },
  // ── 美元／匯率 ─────────────────────────────
  {
    id: 'dxy', name: '美元指數 DXY', short: 'DXY', category: 'fx', frequency: 'daily',
    subtitle: '美元指數｜對主要貨幣',
    unit: 'pt', decimals: 2, sources: [{ provider: 'yahoo', symbol: 'DX-Y.NYB' }], transform: 'none',
    market: true,
    rule: { kind: 'risingIsBearish', lookback: 20, mode: 'pct', bearAt: 1.5, bullAt: -1.5 },
    weight: 0.5, maxAgeDays: 5, note: '美元走強通常伴隨資金撤出新興市場',
  },
  {
    id: 'usdtwd', name: '美元／新台幣', short: 'USD/TWD', category: 'fx', frequency: 'daily',
    subtitle: '美元兌台幣｜升＝台幣貶',
    unit: 'TWD', decimals: 3,
    sources: [{ provider: 'yahoo', symbol: 'TWD=X' }, { provider: 'fred', symbol: 'DEXTAUS' }],
    transform: 'none', market: true,
    rule: { kind: 'risingIsBearish', lookback: 20, mode: 'pct', bearAt: 1.5, bullAt: -1.5 },
    weight: 0.5, maxAgeDays: 10, note: '數值上升＝台幣貶值，常反映外資匯出',
  },
  // 只給「政策利率」面板第四格與「升息 × 台幣」回測用：FRED 1983-10 起且乾淨（Yahoo TWD=X 從 2004-03 起、2011～2016 每天 ±3% 亂跳）；
  // 面板以它為主、Yahoo 只補最近幾天。不列入指標表與計分
  {
    id: 'usdtwd_legacy', name: '美元／新台幣（FRED，長期歷史）', short: 'USD/TWD舊', category: 'fx', frequency: 'daily',
    unit: 'TWD', decimals: 3, sources: [{ provider: 'fred', symbol: 'DEXTAUS' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 100_000, note: '', hidden: true,
  },
  // 亞洲匯率（跨市場對照面板用；只抓取、不列入指標表與計分）
  // 判斷外資撤出要三角確認：當地股跌＋當地貨幣貶＋DXY 沒同步漲；只有貨幣貶、DXY 也漲＝全球美元回流，不是針對該國
  {
    id: 'usdkrw', name: '美元／韓元', short: 'USD/KRW', category: 'fx', frequency: 'daily',
    subtitle: '美元兌韓元｜升＝韓元貶',
    unit: 'KRW', decimals: 2, sources: [{ provider: 'yahoo', symbol: 'KRW=X' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 10, hidden: true,
    note: '數值上升＝韓元貶值；韓元與台幣同為風險貨幣，外資賣韓股換回美元時韓元走貶。跨市場對照面板用，不計分',
  },
  // 日圓是避險貨幣：恐慌時常「升值」（2024-08 套利交易平倉日股大跌、日圓大升），主要受美日利差驅動，不能用來判斷外資撤出日股
  {
    id: 'usdjpy', name: '美元／日圓', short: 'USD/JPY', category: 'fx', frequency: 'daily',
    subtitle: '美元兌日圓｜避險貨幣，看利差',
    unit: 'JPY', decimals: 3, sources: [{ provider: 'yahoo', symbol: 'JPY=X' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 10, hidden: true,
    note: '數值上升＝日圓貶值。日圓是避險貨幣，市場恐慌時常升值，主要受美日利差驅動，不適合判斷外資是否撤出日股。跨市場對照面板用，不計分',
  },
  // ── 能源 ──────────────────────────────────
  {
    id: 'wti', name: 'WTI 原油', short: 'WTI', category: 'energy', frequency: 'daily',
    subtitle: '美國原油｜美國油價基準',
    unit: 'USD', decimals: 2,
    sources: [{ provider: 'yahoo', symbol: 'CL=F' }, { provider: 'fred', symbol: 'DCOILWTICO' }],
    transform: 'none', market: true,
    rule: { kind: 'risingIsBearish', lookback: 20, mode: 'pct', bearAt: 15, bullAt: null },
    weight: 0, maxAgeDays: 10, note: '油價急漲推升通膨預期與利率；回測觸發樣本太少，僅供參考不計分',
  },
  // WTI 長期歷史（FRED 現貨 DCOILWTICO，1986 起）：Yahoo CL=F 只有 2000-08 起，政策利率面板第五格「油價」接在前面用。
  // 2020-04-20 現貨 −37.63 在 Yahoo 期間內，不會被用到。不列入指標表與計分
  {
    id: 'wti_legacy', name: 'WTI 原油（FRED 現貨，長期歷史）', short: 'WTI舊', category: 'energy', frequency: 'daily',
    unit: 'USD', decimals: 2, sources: [{ provider: 'fred', symbol: 'DCOILWTICO' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 100_000, note: '', hidden: true,
  },
  {
    id: 'brent', name: 'Brent 原油', short: 'Brent', category: 'energy', frequency: 'daily',
    subtitle: '北海原油｜國際油價基準',
    unit: 'USD', decimals: 2,
    sources: [{ provider: 'yahoo', symbol: 'BZ=F' }, { provider: 'fred', symbol: 'DCOILBRENTEU' }],
    transform: 'none', market: true,
    rule: { kind: 'risingIsBearish', lookback: 20, mode: 'pct', bearAt: 15, bullAt: null },
    weight: 0, maxAgeDays: 10, note: '國際油價基準，與 WTI 互相驗證；僅供參考不計分',
  },
  // ── 原物料／風險（跨市場對照面板用；只抓取、不列入指標表與計分） ──
  // 黃金不是戰爭預測器：金價＝實質利率＋美元＋央行買盤＋避險情緒，地緣事件多為事後反應且常反轉；
  // 用途是分辨「今天是哪種行情」（黃金↑油↑殖利率↓＝地緣避險；黃金↑美元↑殖利率↑＝通膨；黃金↑美元↓＝降息預期）
  {
    id: 'gold', name: '黃金（COMEX 近月期貨）', short: '黃金', category: 'commodity', frequency: 'daily',
    subtitle: '黃金期貨｜避險與實質利率',
    unit: 'USD', decimals: 2, sources: [{ provider: 'yahoo', symbol: 'GC=F' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 10, hidden: true,
    note: 'COMEX 黃金近月期貨（美元／盎司）；跨市場對照面板用，不計分',
  },
  // TLT 是美債10Y 殖利率的價格鏡像（存續期間約 16 年：殖利率 +10bp ≈ TLT −1.6%）；Yahoo 即時，比 FRED 的 DGS10 早 1–2 天
  {
    id: 'tlt', name: 'iShares 20 年期以上美債 ETF', short: 'TLT', category: 'rates', frequency: 'daily',
    subtitle: '美債20年ETF｜殖利率升＝價格跌',
    unit: 'USD', decimals: 2, sources: [{ provider: 'yahoo', symbol: 'TLT' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: '美債價格代理：殖利率升則跌，與 10Y 走勢相關約 0.9；可比 FRED 早 1–2 天看到昨晚美債實際走勢。跨市場對照面板用，不計分',
  },
  // 信用利差：Moody's Baa 公司債 − 美債 10Y（1986 起全史）；ICE BofA 高收益債利差 FRED 只提供近 3 年（2026-10 探測：cosd、ALFRED、表格頁皆只回 3 年），
  // 所以規則用 Baa−10Y，HY 利差只當近期參考。兩者只給政策利率面板「降息性質判定」用
  {
    id: 'baa10y', name: '信用利差（Moody\'s Baa 公司債 − 美債 10Y）', short: 'Baa−10Y', category: 'rates', frequency: 'daily',
    subtitle: '信用利差｜Baa − 10Y',
    unit: 'pp', decimals: 2, sources: [{ provider: 'fred', symbol: 'BAA10Y' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 10, hidden: true,
    note: 'Baa 級公司債殖利率減美債 10Y：≥ 2.5pp 警戒、≥ 3.5pp 衰退定價（2011、2016 到過 3.4pp 沒衰退，單獨看太吵）。降息性質判定用，不計分',
  },
  {
    id: 'hy_oas', name: '美國高收益債利差（ICE BofA HY OAS，近 3 年）', short: 'HY利差', category: 'rates', frequency: 'daily',
    subtitle: '高收益債利差｜近 3 年',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'BAMLH0A0HYM2' }], transform: 'none',
    market: false, changeInBp: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 10, hidden: true,
    note: 'FRED 只提供近 3 年，無法回測，只在降息性質判定顯示目前讀數（≥ 400bp 警戒、≥ 600bp 衰退定價）。不計分',
  },
  // 比特幣：24 小時、週末也交易（Yahoo 日 K 以 UTC 日期切，收盤＝台北隔天 08:00，在台股開盤前）。
  // 只給跨市場對照與「比特幣 vs 加權」回測用；BTC-USD 自 2014-09 起
  {
    id: 'btc', name: '比特幣（BTC／USD）', short: '比特幣', category: 'commodity', frequency: 'daily',
    subtitle: '比特幣｜24 小時風險胃口',
    unit: 'USD', decimals: 0, sources: [{ provider: 'yahoo', symbol: 'BTC-USD' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: '比特幣兌美元（Yahoo 彙整報價，UTC 日 K）；週末也交易，可看台股休市期間的風險胃口。跨市場對照面板用，不計分',
  },
  {
    id: 'vix', name: 'VIX 恐慌指數', short: 'VIX', category: 'us_equity', frequency: 'daily',
    subtitle: 'S&P500 隱含波動率｜市場為風險付的保費',
    unit: 'pt', decimals: 2, sources: [{ provider: 'yahoo', symbol: '^VIX' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: 'CBOE 以 S&P 500 選擇權計算的 30 日隱含波動率；比黃金乾淨的風險情緒量尺（不混利率）。跨市場對照面板用，不計分',
  },
  // ── 美股風險溫度面板用（只抓取、不列入指標表與計分；src/shared/usRisk.ts）──
  // VIX 期限結構＝VIX ÷ VIX3M：近月比 3 個月貴（> 1，逆價差）代表市場在搶短期保護
  {
    id: 'vix3m', name: 'VIX3M（S&P 500 三個月隱含波動率）', short: 'VIX3M', category: 'us_equity', frequency: 'daily',
    subtitle: '三個月隱含波動率｜與 VIX 比看期限結構',
    unit: 'pt', decimals: 2, sources: [{ provider: 'yahoo', symbol: '^VIX3M' }, { provider: 'fred', symbol: 'VXVCLS' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: 'CBOE 三個月隱含波動率（2007-12 起）；VIX ÷ VIX3M > 1 為逆價差。美股風險溫度面板用，不計分',
  },
  // 市場廣度＝等權重 ÷ 市值加權：指數創高但比值創低，代表只剩少數權值股在撐
  {
    id: 'rsp', name: 'Invesco S&P 500 等權重 ETF', short: 'RSP', category: 'us_equity', frequency: 'daily',
    subtitle: 'S&P 500 等權重｜看漲勢擴不擴散',
    unit: 'USD', decimals: 2, sources: [{ provider: 'yahoo', symbol: 'RSP' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: 'S&P 500 成分股等權重（2003 起）；與 SPY 相除看市場廣度。美股風險溫度面板用，不計分',
  },
  {
    id: 'spy', name: 'SPDR S&P 500 ETF', short: 'SPY', category: 'us_equity', frequency: 'daily',
    subtitle: 'S&P 500 市值加權 ETF',
    unit: 'USD', decimals: 2, sources: [{ provider: 'yahoo', symbol: 'SPY' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: 'S&P 500 市值加權 ETF；RSP ÷ SPY 的分母。美股風險溫度面板用，不計分',
  },
  // 淨流動性＝Fed 總資產 − 財政部帳戶（TGA）− 隔夜逆回購（RRP）。WALCL、WDTGAL 為週三值（百萬美元，週四公布），RRPONTSYD 為日資料（十億美元）
  {
    id: 'fed_assets', name: 'Fed 總資產（週三值，百萬美元）', short: 'Fed總資產', category: 'macro', frequency: 'weekly',
    subtitle: 'Fed 資產負債表規模',
    unit: 'USD', decimals: 0, sources: [{ provider: 'fred', symbol: 'WALCL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 16, hidden: true,
    note: 'Fed H.4.1 總資產（百萬美元，週三值、週四公布）。美股風險溫度面板的淨流動性用，不計分',
  },
  {
    id: 'tga', name: '美國財政部一般帳戶 TGA（週三值，百萬美元）', short: 'TGA', category: 'macro', frequency: 'weekly',
    subtitle: '財政部在 Fed 的存款',
    unit: 'USD', decimals: 0, sources: [{ provider: 'fred', symbol: 'WDTGAL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 16, hidden: true,
    note: '財政部一般帳戶餘額（百萬美元）：升高＝把錢從銀行體系抽走。淨流動性用，不計分',
  },
  {
    id: 'rrp', name: 'Fed 隔夜逆回購餘額（十億美元）', short: 'RRP', category: 'macro', frequency: 'daily',
    subtitle: '貨幣基金停在 Fed 的錢',
    unit: 'USD', decimals: 1, sources: [{ provider: 'fred', symbol: 'RRPONTSYD' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 10, hidden: true,
    note: '隔夜逆回購餘額（十億美元）：升高＝資金停泊在 Fed、不在市場。淨流動性用，不計分',
  },
  // ── 航運景氣（航運面板用，參考、不計分）────────────────
  // SCFI：上海航交所官方免費只公布最新兩期（多期查詢要登入），歷史從 data/scfi-seed.json（2026-01 起）＋每週累積
  {
    id: 'scfi', name: '上海出口貨櫃運價指數（SCFI 綜合）', short: 'SCFI', category: 'commodity', frequency: 'weekly',
    subtitle: '貨櫃即期運價｜每週五公布',
    unit: 'pt', decimals: 2, sources: [{ provider: 'sse', symbol: 'SCFI' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 16, hidden: true,
    note: '上海出口貨櫃即期運價的綜合指數（2009-10-16＝1000）；反映即期市場，不等於航商的長約價。航運面板用，不計分',
  },
  // 貨櫃三雄還原股價：長榮 2022 配 45 元＋2023 配 70 元，不還原會把除息當成暴跌
  ...(
    [
      ['emc', '2603', '長榮'],
      ['ym', '2609', '陽明'],
      ['wh', '2615', '萬海'],
    ] as const
  ).flatMap(([id, code, name]): IndicatorDef[] => [
    {
      id: `${id}_adj`, name: `${name}（${code}）還原股價`, short: name, category: 'tw_equity', frequency: 'daily',
      unit: 'TWD', decimals: 2, sources: [{ provider: 'yahoo_adj', symbol: `${code}.TW` }], transform: 'none',
      market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 7, hidden: true,
      note: `${name}除權息還原收盤（Yahoo adjclose）；航運面板用，不計分`,
    },
    {
      id: `${id}_rev`, name: `${name}（${code}）月營收`, short: `${name}營收`, category: 'tw_equity', frequency: 'monthly',
      unit: '億', decimals: 1, sources: [{ provider: 'finmind_rev', symbol: code }], transform: 'none',
      market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 50, hidden: true,
      note: `${name}合併月營收（億元，日期＝營收所屬月份 1 日；每月 10 日前公布）；航運面板用，不計分`,
    },
  ]),
  // ── 美國總經 ───────────────────────────────
  {
    id: 'fed', name: 'Fed 政策利率（目標區間）', short: 'Fed利率', category: 'macro', frequency: 'daily',
    subtitle: '聯邦基金利率上緣',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'DFEDTARU' }], transform: 'none',
    market: false, changeInBp: true, rule: { kind: 'policyRate', lookbackDays: 120 },
    weight: 1, maxAgeDays: 10, note: '降息循環通常有利風險資產評價', pairId: 'fed_lower',
  },
  {
    id: 'fed_lower', name: 'Fed 目標區間下緣', short: 'Fed下緣', category: 'macro', frequency: 'daily',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'DFEDTARL' }], transform: 'none',
    market: false, rule: { kind: 'policyRate', lookbackDays: 120 }, weight: 0, maxAgeDays: 10,
    note: '', hidden: true,
  },
  // 2008-12-16 前 FRED 沒有目標區間，只有單一目標利率（DFEDTAR，1982-09～2008-12-15）：
  // 只給「政策利率 vs 通膨」面板拼接長期歷史用，不列入指標表與計分；序列已結束，maxAgeDays 設大避免判過時
  {
    id: 'fed_target_legacy', name: 'Fed 目標利率（2008 年前，單一目標）', short: 'Fed舊目標', category: 'macro', frequency: 'daily',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'DFEDTAR' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 100_000, note: '', hidden: true,
  },
  {
    id: 'cpi', name: 'CPI 年增率', short: 'CPI', category: 'macro', frequency: 'monthly',
    subtitle: '消費者物價｜下游，你買的價',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'CPIAUCNS' }], transform: 'yoy',
    market: false, rule: { kind: 'inflationTrend', lookback: 3, threshold: 0.2 },
    weight: 0.5, maxAgeDays: 75, note: '整體通膨；趨勢下降給 Fed 降息空間（年增率用未季調指數，與 BLS 新聞稿一致）',
  },
  {
    id: 'core_cpi', name: '核心 CPI 年增率', short: '核心CPI', category: 'macro', frequency: 'monthly',
    subtitle: 'CPI 扣食品能源｜Fed 重視',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'CPILFENS' }], transform: 'yoy',
    market: false, rule: { kind: 'inflationTrend', lookback: 3, threshold: 0.2 },
    weight: 1, maxAgeDays: 75, note: '排除食品能源，Fed 更重視的通膨指標（年增率用未季調指數，與 BLS 新聞稿一致）',
  },
  // PPI：回測（2026-10，claude/PPI回測紀錄）顯示對台股 60 日報酬無鑑別力、方向常與通膨邏輯相反 → 參考型不計分；
  // 用途是提前預告 CPI／PCE（PPI 年增 3 月變化與 1–2 個月後核心 PCE 的相關係數約 0.5）
  {
    id: 'ppi', name: 'PPI 最終需求年增率', short: 'PPI', category: 'macro', frequency: 'monthly',
    subtitle: '生產者物價｜上游，出廠價',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'PPIFIS' }], transform: 'yoy',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75,
    note: '生產者出廠價格，通膨的上游；通常比 CPI 早或同週公布，用來預告 CPI／PCE。回測對台股無預測力，僅供參考不計分（季調指數，與 BLS 未季調年增差距通常 <0.1pp）',
  },
  {
    id: 'core_ppi', name: '核心 PPI 年增率', short: '核心PPI', category: 'macro', frequency: 'monthly',
    subtitle: 'PPI 扣食品能源',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'PPIFES' }], transform: 'yoy',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75,
    note: '排除食品能源的生產者價格；其中醫療、機票、投資管理費等項目直接進入核心 PCE。僅供參考不計分',
  },
  // PCE 公布比 CPI 晚（8 月數據 10 月底才被 9 月取代）→ maxAgeDays 95（CPI 為 75）
  // PCE：Fed 2% 通膨目標的正式衡量指標（核心 PCE）。公布晚同月 CPI 約 2 週，且大半可由 CPI＋PPI 分項推算，
  // 對台股判多空與核心 CPI 高度重疊（PPI 回測紀錄）→ 參考型不計分；用途是對照 FOMC（距 2% 目標多遠）
  {
    id: 'pce', name: 'PCE 物價年增率', short: 'PCE', category: 'macro', frequency: 'monthly',
    subtitle: '個人消費支出物價｜Fed 的尺',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'PCEPI' }], transform: 'yoy',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 95,
    note: '個人消費支出物價（BEA），權重隨消費行為變動、含代付醫療，通常低於 CPI 0.3–0.5pp；與 GDP 同日公布。僅供參考不計分',
  },
  {
    id: 'core_pce', name: '核心 PCE 年增率', short: '核心PCE', category: 'macro', frequency: 'monthly',
    subtitle: 'PCE 扣食品能源｜Fed 目標',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'PCEPILFE' }], transform: 'yoy',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 95,
    note: 'Fed 2% 通膨目標看的就是這個；比同月 CPI 晚約 2 週公布，大半可由 CPI＋PPI 分項推算，驚喜小。僅供參考不計分',
  },
  // 月增率用季調指數（市場預期的月增率以季調為準）；只抓取、不單獨顯示
  {
    id: 'cpi_sa', name: 'CPI 指數（季調）', short: 'CPI季調', category: 'macro', frequency: 'monthly',
    unit: 'pt', decimals: 3, sources: [{ provider: 'fred', symbol: 'CPIAUCSL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, note: '', hidden: true,
  },
  {
    id: 'core_cpi_sa', name: '核心 CPI 指數（季調）', short: '核心季調', category: 'macro', frequency: 'monthly',
    unit: 'pt', decimals: 3, sources: [{ provider: 'fred', symbol: 'CPILFESL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, note: '', hidden: true,
  },
  {
    id: 'unrate', name: '美國失業率', short: '失業率', category: 'macro', frequency: 'monthly',
    subtitle: '美國失業率｜Sahm 衰退訊號',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'UNRATE' }], transform: 'none',
    market: false, changeInBp: false, rule: { kind: 'sahm', bullBelow: null },
    weight: 0.5, maxAgeDays: 75, note: 'Sahm 法則：3月均值較前12月低點升 ≥0.5pp 為衰退訊號',
  },
  // 自然失業率（CBO 估計，季資料、含未來推估——抓取時未來日期會被濾掉）：只給政策利率面板「Fed 立場卡」的泰勒法則用，
  // 不列入指標表與計分。季初日期標示，最新一季通常就是本季 → maxAgeDays 放寬到 400
  {
    id: 'nrou', name: '美國自然失業率（CBO 估計）', short: '自然失業率', category: 'macro', frequency: 'quarterly',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'NROU' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 400, note: '', hidden: true,
  },
  // 通膨預期與薪資（政策利率面板「通膨預期與薪資卡」用；參考、不計分、不列入指標表）
  //  - 密大 1 年通膨預期：家庭問卷（FRED MICH，1978 起）；密大 5～10 年預期 FRED 沒有，不抓
  //  - 5 年後的 5 年平均通膨（5Y5Y，FRED T5YIFR，2003 起）：債市隱含的長期通膨預期，Fed 最常引用的市場指標
  //  - 平均時薪年增（FRED CES0500000003 民間全體員工，2006-03 起 → 年增 2007-03 起）
  {
    id: 'mich', name: '密大 1 年通膨預期', short: '密大通膨預期', category: 'macro', frequency: 'monthly',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'MICH' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 95, note: '', hidden: true,
  },
  {
    id: 'be5y5y', name: '5 年後 5 年平均通膨預期（5Y5Y）', short: '5Y5Y', category: 'rates', frequency: 'daily',
    unit: '%', decimals: 2, sources: [{ provider: 'fred', symbol: 'T5YIFR' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 10, note: '', hidden: true,
  },
  {
    id: 'ahe', name: '平均時薪年增率', short: '時薪年增', category: 'macro', frequency: 'monthly',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'CES0500000003' }], transform: 'yoy',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, note: '', hidden: true,
  },
  {
    id: 'nfp', name: '非農就業新增', short: '非農', category: 'macro', frequency: 'monthly',
    subtitle: '非農就業｜每月新增工作數',
    unit: 'k', decimals: 0, sources: [{ provider: 'fred', symbol: 'PAYEMS' }], transform: 'diff',
    market: false, rule: { kind: 'payrolls', bullAt: null, bearAt: 0 },
    weight: 0.5, maxAgeDays: 75, note: '每月新增就業人數（千人）；以 3 個月平均判斷',
  },
  {
    id: 'gdp', name: '美國實質 GDP（年化季增）', short: '實質GDP', category: 'macro', frequency: 'quarterly',
    subtitle: '美國實質 GDP｜年化季增',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'A191RL1Q225SBEA' }], transform: 'none',
    market: false, rule: { kind: 'growth', bullAt: 2, bearAt: 0 },
    weight: 0.5, maxAgeDays: 230, note: 'BEA 公布之實質 GDP 年化季增率（季度結束約 1 個月後初值）',
  },
  {
    id: 'gdpnow', name: 'Atlanta Fed GDPNow', short: 'GDPNow', category: 'macro', frequency: 'quarterly',
    subtitle: '亞特蘭大 Fed 即時預估',
    unit: '%', decimals: 1, sources: [{ provider: 'fred', symbol: 'GDPNOW' }], transform: 'none',
    market: false, rule: { kind: 'growth', bullAt: 2, bearAt: 0 },
    weight: 0.5, maxAgeDays: 200, note: '當季 GDP 即時預估（日期為所預估的季度起始日）',
  },
  {
    id: 'gdp_nominal', name: '美國名目 GDP (年化, 十億美元)', short: '名目GDP', category: 'macro', frequency: 'quarterly',
    subtitle: '用當期價格算的 GDP 規模',
    unit: 'USD', decimals: 0, sources: [{ provider: 'fred', symbol: 'GDP' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 230, hidden: true,
    note: 'BEA 名目 GDP (季調年化, 十億美元): Fed 資產占 GDP 比重的分母、GDP 規模圖。政策利率面板用，不計分',
  },
  {
    id: 'gdp_real', name: '美國實質 GDP 規模 (年化, 2017 年物價, 十億美元)', short: '實質GDP規模', category: 'macro', frequency: 'quarterly',
    subtitle: '扣掉物價的 GDP 規模',
    unit: 'USD', decimals: 0, sources: [{ provider: 'fred', symbol: 'GDPC1' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 230, hidden: true,
    note: 'BEA 實質 GDP (季調年化, 2017 年連鎖美元, 十億): GDP 規模圖。政策利率面板用，不計分',
  },
  {
    id: 'm2', name: '美國 M2 貨幣供給 (季調, 十億美元)', short: 'M2', category: 'macro', frequency: 'monthly',
    subtitle: '現金＋存款＋零售貨幣基金',
    unit: 'USD', decimals: 0, sources: [{ provider: 'fred', symbol: 'M2SL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 100, hidden: true,
    note: 'Fed H.6 的 M2 (季調, 十億美元, 每月第 4 週公布上個月)。政策利率面板 M2 vs 名目 GDP 年增用，不計分',
  },
  // 聯邦債務: 季底餘額, 日期 = 季度起始日; 約季度結束 2 個月後更新, 所以過時門檻比 GDP 寬
  {
    id: 'fed_debt', name: '美國聯邦債務總額 (季底, 百萬美元)', short: '聯邦債務', category: 'macro', frequency: 'quarterly',
    subtitle: '含政府內部持有',
    unit: 'USD', decimals: 0, sources: [{ provider: 'fred', symbol: 'GFDEBTN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 280, hidden: true,
    note: '聯邦債務總額 (百萬美元, 季底)。政策利率面板 GDP 規模的債務占比用，不計分',
  },
  {
    id: 'fed_debt_public', name: '美國聯邦債務: 公眾持有 (季底, 百萬美元)', short: '公眾持有債務', category: 'macro', frequency: 'quarterly',
    subtitle: '要向市場借的部分，含 Fed 持有',
    unit: 'USD', decimals: 0, sources: [{ provider: 'fred', symbol: 'FYGFDPUN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 280, hidden: true,
    note: '公眾持有的聯邦債務 (百萬美元, 季底)。政策利率面板 GDP 規模的債務占比用，不計分',
  },
  // ── 美股 ──────────────────────────────────
  {
    id: 'spx', name: 'S&P 500', short: 'S&P500', category: 'us_equity', frequency: 'daily',
    subtitle: '標普500｜美股大盤',
    unit: 'pt', decimals: 2,
    sources: [{ provider: 'yahoo', symbol: '^GSPC' }, { provider: 'fred', symbol: 'SP500' }],
    transform: 'none', market: true, rule: { kind: 'trend' }, weight: 0.25, maxAgeDays: 5,
    note: '美股大盤風險偏好',
  },
  {
    id: 'nasdaq', name: 'NASDAQ 綜合指數', short: 'NASDAQ', category: 'us_equity', frequency: 'daily',
    subtitle: '那斯達克｜美股科技股',
    unit: 'pt', decimals: 2,
    sources: [{ provider: 'yahoo', symbol: '^IXIC' }, { provider: 'fred', symbol: 'NASDAQCOM' }],
    transform: 'none', market: true, rule: { kind: 'trend' }, weight: 0.25, maxAgeDays: 5,
    note: '科技股風向，與台股電子權值連動高',
  },
  {
    id: 'sox', name: '費城半導體指數', short: '費半SOX', category: 'us_equity', frequency: 'daily',
    subtitle: '費城半導體｜台股電子領先',
    unit: 'pt', decimals: 2, sources: [{ provider: 'yahoo', symbol: '^SOX' }], transform: 'none',
    market: true, rule: { kind: 'trend' }, weight: 0.5, maxAgeDays: 5,
    note: '與台股（半導體權重高）連動最直接',
  },
  // ── 美股估值（僅供參考，權重 0；「美股估值」面板用）──
  // 本益比＝指數 ÷ 近 12 月 as-reported EPS（Shiller 月資料，multpl.com 整理）。估值高低決定部位大小，不是進出場時機：
  // 2013–2021 本益比都在 20 倍以上卻續漲，forward P/E 對未來一年報酬幾乎沒有預測力（對 10 年報酬相關約 0.5）
  {
    id: 'spx_pe', name: 'S&P 500 本益比（近 12 月 as-reported EPS）', short: 'S&P本益比', category: 'us_equity', frequency: 'monthly',
    subtitle: '美股估值｜指數÷近12月EPS',
    unit: '倍', decimals: 1, sources: [{ provider: 'multpl', symbol: 'SP500_PE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 45, chart: 'line',
    // 區間＝「美股估值」面板河流圖的倍數線：15（百年均值 16 以下）、19（2010 起 25 分位）、23（2010 起中位數）、27（本循環天花板）
    zones: [
      { max: 15, label: '便宜', color: '--lamp-blue' },
      { max: 19, label: '偏低', color: '--lamp-yellowblue' },
      { max: 23, label: '合理', color: '--lamp-green' },
      { max: 27, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 27, label: '27倍' },
      { value: 23, label: '23倍' },
      { value: 19, label: '19倍' },
      { value: 15, label: '15倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（估值高低用來決定部位大小，不是進出場時機）',
    note: 'S&P 500 指數 ÷ 近 12 月 as-reported EPS（Shiller 月資料；最新一筆以最新收盤與最新已公布 EPS 估計）。1871 年起均值 16 倍、中位數 15 倍；2010 年起中位數約 23 倍。本益比高不等於會跌：2013–2021 都在 20 倍以上續漲，對未來一年報酬幾乎沒有預測力；它決定的是「跌 25% 時你能不能撐住」的部位大小。河道隨 EPS 上升而上移，指數橫盤也能從貴變合理。僅供參考不計分',
  },
  // 預估本益比：FactSet 每週五 Earnings Insight 的「forward 12-month P/E ratio」（未來 12 個月 bottom-up EPS）。
  // 沒有免費歷史序列，只能從 2026-10 起每週累積一筆；S&P 官方 xlsx 對 GitHub 主機回 403
  {
    id: 'spx_fwd_pe', name: 'S&P 500 預估本益比（未來 12 月 EPS，FactSet）', short: 'S&P預估本益比', category: 'us_equity', frequency: 'weekly',
    subtitle: '美股估值｜指數÷未來12月預估EPS',
    unit: '倍', decimals: 1, sources: [{ provider: 'factset', symbol: 'SP500_FWD_PE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 21, chart: 'line',
    rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（與近 12 月本益比的差距＝市場押注的盈餘成長）',
    note: 'FactSet Earnings Insight 週報（每週五）：S&P 500 指數 ÷ 未來 12 個月分析師 bottom-up EPS 預估。近 12 月本益比 26 倍 vs 預估 19 倍的差距，就是市場押注的盈餘成長；預估 EPS 一下修，預估本益比會瞬間變貴。2026-10 起每週累積，無法回補歷史。僅供參考不計分',
  },
  // 月平均收盤價（名目）：只拿來推算近 12 月 EPS＝價格 ÷ 本益比（multpl 的 EPS 頁是通膨調整後的實質值），不單獨顯示
  {
    id: 'spx_price_m', name: 'S&P 500 月平均收盤價（Shiller）', short: 'S&P月均價', category: 'us_equity', frequency: 'monthly',
    unit: 'pt', decimals: 2, sources: [{ provider: 'multpl', symbol: 'SP500_PRICE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 45, hidden: true, note: '',
  },
  // 席勒本益比（CAPE）：實質價格 ÷ 近 10 年實質 EPS 平均；面板讀數用，不單獨顯示
  {
    id: 'spx_cape', name: '席勒本益比 CAPE（S&P 500）', short: 'CAPE', category: 'us_equity', frequency: 'monthly',
    unit: '倍', decimals: 1, sources: [{ provider: 'multpl', symbol: 'SHILLER_PE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 45, hidden: true,
    note: '實質價格 ÷ 近 10 年實質 EPS 平均（Shiller）；1881 年起均值約 17 倍，2000 年高點 44 倍。美股估值面板用，不計分',
  },
  // ── 亞股（跨市場對照面板用；只抓取、不列入指標表與計分） ──
  {
    id: 'nikkei', name: '日經 225', short: '日經225', category: 'asia_equity', frequency: 'daily',
    subtitle: '日本股市｜與台股同時段',
    unit: 'pt', decimals: 2, sources: [{ provider: 'yahoo', symbol: '^N225' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: '與台股同時段交易的亞洲主要市場；跨市場對照面板用，不計分',
  },
  {
    id: 'kospi', name: '韓國 KOSPI', short: 'KOSPI', category: 'asia_equity', frequency: 'daily',
    subtitle: '韓國股市｜半導體、記憶體',
    unit: 'pt', decimals: 2, sources: [{ provider: 'yahoo', symbol: '^KS11' }], transform: 'none',
    market: true, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: '三星、SK 海力士占比高，產業結構與台股最接近且同時段交易；跨市場對照面板用，不計分',
  },
  // ── 日股估值（僅供參考，權重 0；「日股估值」面板用）──
  // 日經平均プロフィル日次投資指標（2004-09 起、日資料）。PER 用日經的「今期預估利益」→ 本來就是預估本益比；
  // 本決算公布日翌日起逐家切換到下一年度預估，所以每年 4 月底～5 月中 EPS 會整批換年度、本益比跳一格
  {
    id: 'jp_fwd_pe', name: '日經 225 預估本益比（指數基準，日經預估 EPS）', short: '日經預估本益比', category: 'asia_equity', frequency: 'daily',
    subtitle: '日股估值｜日經225÷今期預估EPS',
    unit: '倍', decimals: 2, sources: [{ provider: 'nikkei', symbol: 'PER_INDEX' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 7, chart: 'line',
    // 區間＝「日股估值」面板河流圖的倍數線（2010 起月底值：25 分位 16.8、中位數 18.8、75 分位 21.1、90 分位 23.8）
    zones: [
      { max: 14, label: '便宜', color: '--lamp-blue' },
      { max: 17, label: '偏低', color: '--lamp-yellowblue' },
      { max: 20, label: '合理', color: '--lamp-green' },
      { max: 23, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 23, label: '23倍' },
      { value: 20, label: '20倍' },
      { value: 17, label: '17倍' },
      { value: 14, label: '14倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（待回測；估值用來決定部位大小）',
    note: '日經 225 ÷ 日經平均 EPS（225 檔今期預估 EPS × 株価換算係数 ÷ 除数），日經指數官網每日公布（2004 年 9 月起）。這是預估值：本決算公布日翌日起逐家切換到下一年度預估，每年 4 月底～5 月中會整批換年度、本益比跳一格，不是估值變了。日經 225 是價格加權，Fast Retailing、Advantest、軟銀、東京威力科創占比高，指數基準本益比會被少數權值股帶著走（2026 年比加重平均高 4～5 倍）；加重平均（日經新聞刊登值）另列在面板讀數。2009 年獲利崩跌時曾到 45 倍以上。僅供參考不計分',
  },
  {
    id: 'jp_fwd_pe_w', name: '日經 225 預估本益比（加重平均：總市值 ÷ 預估利益總額）', short: '日經加重本益比', category: 'asia_equity', frequency: 'daily',
    unit: '倍', decimals: 2, sources: [{ provider: 'nikkei', symbol: 'PER_WEIGHTED' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 7, hidden: true,
    note: '225 檔總市值 ÷ 今期預估利益總額（日經新聞朝刊刊登的日經平均 PER）。不受價格加權影響，2010 起中位數約 15 倍。日股估值面板讀數用，不計分',
  },
  {
    id: 'jp_pb', name: '日經 225 股價淨值比（指數基準，最近決算實績）', short: '日經淨值比', category: 'asia_equity', frequency: 'daily',
    subtitle: '日股估值｜日經225÷每股淨值',
    unit: '倍', decimals: 2, sources: [{ provider: 'nikkei', symbol: 'PBR_INDEX' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 7, chart: 'line',
    zones: [
      { max: 1.2, label: '便宜', color: '--lamp-blue' },
      { max: 1.6, label: '合理', color: '--lamp-green' },
      { max: 2.0, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 2, label: '2倍' },
      { value: 1.6, label: '1.6倍' },
      { value: 1.2, label: '1.2倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（待回測）',
    note: '日經 225 ÷ 日經平均 BPS（最近決算含季報的實績每股淨值），日資料、2004 年 9 月起。2012 年底 1.1 倍（安倍經濟學起點）、2020 年 3 月 1.0 倍；東證 2023 年起要求 PBR 1 倍以下公司改善。僅供參考不計分',
  },
  {
    id: 'jp_pb_w', name: '日經 225 股價淨值比（加重平均）', short: '日經加重淨值比', category: 'asia_equity', frequency: 'daily',
    unit: '倍', decimals: 2, sources: [{ provider: 'nikkei', symbol: 'PBR_WEIGHTED' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 7, hidden: true,
    note: '225 檔總市值 ÷ 自己資本合計。日股估值面板讀數用，不計分',
  },
  {
    id: 'jp_dy', name: '日經 225 殖利率（指數基準，預估股利）', short: '日經殖利率', category: 'asia_equity', frequency: 'daily',
    unit: '%', decimals: 2, sources: [{ provider: 'nikkei', symbol: 'DY_INDEX' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 7, hidden: true,
    note: '日經平均 DPS（今期預估股利）÷ 日經 225。日股估值面板讀數用，不計分',
  },
  // 外資撤出亞洲的直接證據（匯率只是結果）；KRX 官方平台需登入，改用 Naver（資料源自韓國交易所）
  {
    id: 'kr_foreign', name: '韓國外資買賣超（KOSPI）', short: '韓外資', category: 'asia_equity', frequency: 'daily',
    subtitle: '外國人 KOSPI 淨買賣｜億韓元',
    unit: '億', decimals: 0, sources: [{ provider: 'naver_kr', symbol: 'KOSPI_FOREIGN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, flow: true, chart: 'histogram',
    note: '外國人在韓國 KOSPI 的每日淨買賣（億韓元，Naver Pay 證券；2010 年起）。跨市場對照面板換算成億美元與台灣外資並列，不計分',
  },
  // ── 韓股估值（僅供參考，權重 0；「韓股估值」面板用）──
  // KRX 月底值（ECOS／KOSIS 轉載，2004-01 起）。KRX 的本益比用「最近一期年度（含半年報）實績純益」：
  // 財報併入時整批換分母（2026-09 從 18.6 倍跳到 11.4 倍），獲利循環大的韓股本益比會在獲利高峰時最低、谷底時飆高 → 主角是淨值比
  {
    id: 'kr_pb', name: 'KOSPI 股價淨值比（KRX 月底值）', short: 'KOSPI淨值比', category: 'asia_equity', frequency: 'monthly',
    subtitle: '韓股估值｜KOSPI總市值÷淨值',
    unit: '倍', decimals: 2, sources: [{ provider: 'kosis', symbol: 'KOSPI_PBR' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, chart: 'line',
    // 區間＝「韓股估值」面板河流圖的倍數線（2004 起月底值：25 分位 0.98、中位數 1.13、75 分位 1.28、90 分位 1.46；
    // 2008-11 0.90、2020-03 0.71、2022-09 0.83 是谷底，2007-10 1.90 是 2025 年以前的高點）；2026 年 2 倍以上是史無前例
    zones: [
      { max: 0.9, label: '便宜', color: '--lamp-blue' },
      { max: 1.1, label: '偏低', color: '--lamp-yellowblue' },
      { max: 1.3, label: '合理', color: '--lamp-green' },
      { max: 1.6, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 1.6, label: '1.6倍' },
      { value: 1.3, label: '1.3倍' },
      { value: 1.1, label: '1.1倍' },
      { value: 0.9, label: '0.9倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（待回測；韓股估值以淨值比為主）',
    note: '韓國交易所 KOSPI 總市值 ÷ 淨值總額，月底值（2004 年 1 月起；KOSIS 轉載）。韓國在地「PBR 1 倍」是著名的底部參考：2008 年 10 月 0.8、2020 年 3 月 0.9、2022 年 9 月 0.85；2026 年記憶體超級循環把淨值比推到 2 倍以上（史上第一次），分母是帳面淨值、不受單年獲利起伏影響，比本益比更適合判斷韓股高低基期。僅供參考不計分',
  },
  {
    id: 'kr_pe', name: 'KOSPI 本益比（KRX 月底值，最近一期年度實績純益）', short: 'KOSPI本益比', category: 'asia_equity', frequency: 'monthly',
    subtitle: '韓股估值｜KOSPI總市值÷最近年度純益',
    unit: '倍', decimals: 2, sources: [{ provider: 'ecos', symbol: 'KOSPI_PER' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, chart: 'line',
    // 2004 起月底值：25 分位 11.7、中位數 14.1、75 分位 16.6、90 分位 21；2005-04 7.4、2008-11 8.6、2022-09 9.3 是谷底
    zones: [
      { max: 9, label: '便宜', color: '--lamp-blue' },
      { max: 12, label: '偏低', color: '--lamp-yellowblue' },
      { max: 15, label: '合理', color: '--lamp-green' },
      { max: 18, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 18, label: '18倍' },
      { value: 15, label: '15倍' },
      { value: 12, label: '12倍' },
      { value: 9, label: '9倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（循環股市場：獲利高峰時本益比最低，單看會給反向訊號）',
    note: '韓國交易所 KOSPI 總市值 ÷ 最近一期年度（含半年報）實績純益總額，月底值（2004 年 1 月起；韓國銀行 ECOS）。不是近四季滾動：年報、半年報併入時整批換分母（2026 年 9 月從 18.6 倍跳到 11.4 倍），獲利崩跌時本益比飆高（2009 年、2019 年、2023 年都在 20 倍以上）、獲利高峰時最低。韓股是三星、海力士主導的循環股市場，本益比要搭配淨值比看。僅供參考不計分',
  },
  {
    id: 'kr_fwd_pe', name: 'KOSPI 預估本益比（MSCI 韓國，未來 12 月預估 EPS）', short: '韓股預估本益比', category: 'asia_equity', frequency: 'monthly',
    subtitle: '韓股估值｜MSCI韓國÷未來12月預估EPS',
    unit: '倍', decimals: 2, sources: [{ provider: 'msci_kr', symbol: 'FWD_PE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, chart: 'line',
    zones: [
      { max: 7, label: '便宜', color: '--lamp-blue' },
      { max: 9, label: '偏低', color: '--lamp-yellowblue' },
      { max: 12, label: '合理', color: '--lamp-green' },
      { max: 14, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 12, label: '12倍' },
      { value: 9, label: '9倍' },
      { value: 7, label: '7倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（Wayback 存檔月份有限，無法回測；循環高峰時預估本益比極低是常態，不是便宜）',
    note: 'MSCI 韓國指數（約 90 檔大中型股，三星、SK 海力士占比高）÷ 分析師未來 12 個月預估 EPS，月底值，每月初更新（MSCI 官方 factsheet）。2026 年 9 月底 4.95 倍、近 12 月 10.25 倍：市場押注獲利再翻倍，是記憶體超級循環的典型「高峰本益比」——循環股在獲利高峰時預估本益比最低，不代表便宜。僅供參考不計分',
  },
  {
    id: 'kr_msci_pe', name: 'MSCI 韓國近 12 月本益比', short: 'MSCI韓國本益比', category: 'asia_equity', frequency: 'monthly',
    unit: '倍', decimals: 2, sources: [{ provider: 'msci_kr', symbol: 'PE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, hidden: true,
    note: 'MSCI 韓國指數 ÷ 近 12 月實績 EPS（factsheet）。韓股估值面板用來算預估本益比隱含的 EPS 成長，不計分',
  },
  {
    id: 'kr_msci_pb', name: 'MSCI 韓國股價淨值比', short: 'MSCI韓國淨值比', category: 'asia_equity', frequency: 'monthly',
    unit: '倍', decimals: 2, sources: [{ provider: 'msci_kr', symbol: 'PBV' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, hidden: true,
    note: 'MSCI 韓國指數的股價淨值比（factsheet）。韓股估值面板讀數用，與 KRX 全市場值對照，不計分',
  },
  {
    id: 'kr_dy', name: 'KOSPI 殖利率（KRX 月底值）', short: 'KOSPI殖利率', category: 'asia_equity', frequency: 'monthly',
    unit: '%', decimals: 2, sources: [{ provider: 'ecos', symbol: 'KOSPI_DY' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, hidden: true,
    note: '韓國交易所 KOSPI 股利總額 ÷ 總市值，月底值（2004 年 1 月起；韓國銀行 ECOS）。韓股估值面板讀數用，不計分',
  },
  // ── 台股 ──────────────────────────────────
  {
    id: 'taiex', name: '台灣加權指數', short: '加權指數', category: 'tw_equity', frequency: 'daily',
    subtitle: '台灣加權指數｜上市大盤',
    unit: 'pt', decimals: 2,
    sources: [{ provider: 'yahoo', symbol: '^TWII' }, { provider: 'twse', symbol: 'TAIEX' }],
    transform: 'none', market: true, rule: { kind: 'trend' }, weight: 0.5, maxAgeDays: 5,
    note: '台股大盤自身趨勢',
  },
  {
    id: 'tpex', name: '櫃買指數', short: '櫃買指數', category: 'tw_equity', frequency: 'daily',
    subtitle: '櫃買指數｜上櫃中小型股',
    unit: 'pt', decimals: 2, sources: [{ provider: 'tpex', symbol: 'TPEX_INDEX' }], transform: 'none',
    market: true, rule: { kind: 'trend' }, weight: 0.25, maxAgeDays: 5,
    note: '中小型股風險偏好',
  },
  // ── 台股估值（僅供參考，權重 0；「台股估值」面板用）──
  // 證交所月報的大盤（加權指數採樣股票）值，月底、1999 年起。回測（2026-10，claude/台股估值回測紀錄）：
  // 估值區間對之後一年報酬，前段（1999–2012）與後段（2013–）方向不一致 → 只看不計分
  {
    id: 'tw_pe', name: '台股本益比（大盤市值 ÷ 近四季純益，證交所月報）', short: '台股本益比', category: 'tw_equity', frequency: 'monthly',
    subtitle: '台股估值｜大盤市值÷近四季純益',
    unit: '倍', decimals: 2, sources: [{ provider: 'twse_val', symbol: 'PE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 85, chart: 'line',
    // 區間＝「台股估值」面板河流圖的倍數線：15（2005 起 25 分位）、19（約 70 分位）、23（約 90 分位）；11 以下是 2009、2022 年谷底
    zones: [
      { max: 11, label: '便宜', color: '--lamp-blue' },
      { max: 15, label: '偏低', color: '--lamp-yellowblue' },
      { max: 19, label: '合理', color: '--lamp-green' },
      { max: 23, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 27, label: '27倍' },
      { value: 23, label: '23倍' },
      { value: 19, label: '19倍' },
      { value: 15, label: '15倍' },
      { value: 11, label: '11倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（2026-10 回測：估值區間對之後一年報酬前後兩段方向不一致；估值用來決定部位大小）',
    note: '證交所大盤（加權指數採樣股票）總市值 ÷ 近四季純益總額，月底值，每月第 7 個營業日左右公布上月（1999 年起）。2005 年起中位數約 17 倍。台股獲利循環大：2009 年 1 月 9 倍、一年後 125 倍（獲利崩跌、分母變小），所以獲利谷底時本益比偏高、高峰時看起來便宜，要搭配淨值比一起看。回測：本益比區間對之後一年報酬前後兩段方向不一致。僅供參考不計分',
  },
  {
    id: 'tw_pb', name: '台股股價淨值比（大盤市值 ÷ 淨值，證交所月報）', short: '台股淨值比', category: 'tw_equity', frequency: 'monthly',
    subtitle: '台股估值｜大盤市值÷淨值',
    unit: '倍', decimals: 2, sources: [{ provider: 'twse_val', symbol: 'PB' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 85, chart: 'line',
    zones: [
      { max: 1.5, label: '便宜', color: '--lamp-blue' },
      { max: 2, label: '合理', color: '--lamp-green' },
      { max: 2.5, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 2.5, label: '2.5倍' },
      { value: 2, label: '2倍' },
      { value: 1.5, label: '1.5倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（淨值比 ≥2.5 之後一年：2000 年約 −40%、2024–25 年 −2%～+92%，同一門檻在不同時代結果相反）',
    note: '證交所大盤總市值 ÷ 淨值總額，月底值（1999 年起）。不受單季獲利起伏影響，比本益比穩定；但 AI 循環讓台積電等權值股的 ROE 拉高，淨值比天花板跟著上移（2026 年 4 倍以上，2025 年以前最高 3.2 倍）。「1.8 以上減碼」這類固定門檻 2023 年起每個月都觸發，照做會錯過大漲。僅供參考不計分',
  },
  // 預估本益比：MSCI 台灣指數 factsheet（每月一次、上月底值）。2021 起只有 Wayback 存檔的 14 個月份，之後每月累積
  {
    id: 'tw_fwd_pe', name: '台股預估本益比（MSCI 台灣，未來 12 月預估 EPS）', short: '台股預估本益比', category: 'tw_equity', frequency: 'monthly',
    subtitle: '台股估值｜MSCI台灣÷未來12月預估EPS',
    unit: '倍', decimals: 2, sources: [{ provider: 'msci_tw', symbol: 'FWD_PE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, chart: 'line',
    // 區間＝面板「建議」：15 倍以下可加碼（長期均值約 15）、15–20 正常持有、20 以上不加碼；23 以上是十年高點區
    zones: [
      { max: 12, label: '便宜', color: '--lamp-blue' },
      { max: 15, label: '偏低', color: '--lamp-yellowblue' },
      { max: 20, label: '合理', color: '--lamp-green' },
      { max: 23, label: '偏高', color: '--lamp-yellowred' },
      { max: Infinity, label: '昂貴', color: '--lamp-red' },
    ],
    refLines: [
      { value: 23, label: '23倍' },
      { value: 20, label: '20倍' },
      { value: 15, label: '15倍' },
    ],
    zoneStreak: true, rowReason: true,
    infoRule: '僅供參考，不判多空、不計分（2021 起只有 15 個月份，無法回測；看預估 EPS 每月是否下修）',
    note: 'MSCI 台灣指數（74 檔大中型股，台積電約占 54%）÷ 分析師未來 12 個月預估 EPS，月底值，每月初更新（MSCI 官方 factsheet）。與近 12 月本益比的差距＝市場押注的盈餘成長；預估 EPS 一下修，預估本益比就會變貴。與加權指數口徑不同（彭博的加權預估本益比通常較低），只跟自己的歷史比。2021 起 Wayback 存檔 14 個月份，之後每月累積。僅供參考不計分',
  },
  // 預估 EPS 月變化：預估本益比的分母。由各期 factsheet 反推（價格 ÷ 預估本益比 × 美元兌台幣），不另外抓取，
  // 管線在抓完 msci_tw 與 usdtwd 後計算（scripts/fetch-data/pipeline.ts）。
  {
    id: 'tw_fwd_eps', name: '台股預估 EPS 月變化（MSCI 台灣，未來 12 月預估 EPS 與上期比）', short: '台股預估EPS', category: 'tw_equity', frequency: 'monthly',
    subtitle: '台股估值｜未來12月預估EPS 與上期比',
    unit: '%', decimals: 1, sources: [{ provider: 'msci_tw', symbol: 'FWD_EPS' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 75, chart: 'histogram',
    // 未來 12 月的窗格每月往後滾，正常情況下預估值應小幅上升；持平到 -3% 已是偏弱，-3% 以下是明顯下修
    zones: [
      { max: -3, label: '下修', color: '--lamp-red' },
      { max: 0, label: '偏弱', color: '--lamp-yellowred' },
      { max: 3, label: '微幅上修', color: '--lamp-yellowblue' },
      { max: Infinity, label: '上修', color: '--lamp-green' },
    ],
    refLines: [{ value: 0, label: '0%' }],
    zoneStreak: true, rowReason: true, signedValue: true,
    infoRule: '僅供參考，不判多空、不計分（2021 起只有 15 個月份，無法回測）。預估 EPS 連 2 個月下修＝預估本益比「合理」的前提鬆動，比本益比高低更早提醒',
    note: '預估本益比的分母。由 MSCI 台灣 factsheet 反推：未來 12 月預估 EPS ∝ 指數價格 ÷ 預估本益比 × 美元兌台幣，每期與上一期相比。預估本益比下降可能是股價跌（健康修正），也可能是 EPS 被上修；本益比不變但 EPS 下修才是真正變貴——這個指標直接看分母。2021 起 Wayback 存檔不連續（相隔 1～15 個月，變化幅度較大），2025-12 起每月一筆。僅供參考不計分',
  },
  // 大盤殖利率：面板讀數用，不單獨顯示
  {
    id: 'tw_dy', name: '台股殖利率（大盤，證交所月報）', short: '台股殖利率', category: 'tw_equity', frequency: 'monthly',
    unit: '%', decimals: 2, sources: [{ provider: 'twse_val', symbol: 'DY' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 85, hidden: true,
    note: '大盤股利總額 ÷ 總市值（含股票股利；報表另附現金殖利率）。台股估值面板讀數用，不計分',
  },
  // ── 台股籌碼（僅供參考，權重 0；待回測驗證後再決定是否計分） ──
  {
    id: 'fut_foreign_oi', name: '外資台指期淨未平倉', short: '外資期淨OI', category: 'tw_chips', frequency: 'daily',
    subtitle: '外資台指期淨未平倉口數',
    unit: '口', decimals: 0, sources: [{ provider: 'taifex', symbol: 'TXF_FOREIGN_OI' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line',
    note: '外資在臺股期貨（大台）的多空未平倉口數淨額；負值為淨空單。外資空單常是現貨避險，不等於看空',
  },
  {
    id: 'fut_foreign_oi_chg', name: '外資台指期淨未平倉增減', short: '外資期增減', category: 'tw_chips', frequency: 'daily',
    unit: '口', decimals: 0, sources: [{ provider: 'taifex', symbol: 'TXF_FOREIGN_OI' }], transform: 'diff',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, derivedFrom: 'fut_foreign_oi', flow: true,
    chart: 'histogram', note: '與前一交易日相比的淨未平倉變化；正值＝多單增加或空單回補',
  },
  {
    id: 'opt_foreign_net', name: '外資台指選擇權多空淨金額', short: '外資選擇權', category: 'tw_chips', frequency: 'daily',
    subtitle: '外資台指選擇權淨金額',
    unit: '億', decimals: 2, sources: [{ provider: 'taifex', symbol: 'TXO_FOREIGN_NET' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line',
    note: '外資 CALL 未平倉金額淨額 − PUT 未平倉金額淨額（億元）；正值偏多、負值偏空。看金額不看口數；週選擇權結算日前後會劇烈跳動',
  },
  {
    id: 'top10_specific_oi', name: '前十大特定法人台指期淨未平倉', short: '十大法人期', category: 'tw_chips', frequency: 'daily',
    subtitle: '十大特定法人台指期淨未平倉',
    unit: '口', decimals: 0, sources: [{ provider: 'taifex', symbol: 'TX_TOP10_SPECIFIC' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line',
    note: '大額交易人資料：所有月份合計、前十大特定法人買方 − 賣方（大台約當，含小台÷4、微台÷20）。特定法人以外資為主，可與外資台指期互相驗證',
  },
  {
    id: 'top10_specific_oi_chg', name: '前十大特定法人台指期淨未平倉增減', short: '十大法人增減', category: 'tw_chips',
    frequency: 'daily', unit: '口', decimals: 0, sources: [{ provider: 'taifex', symbol: 'TX_TOP10_SPECIFIC' }],
    transform: 'diff', market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, derivedFrom: 'top10_specific_oi',
    flow: true, chart: 'histogram', note: '與前一交易日相比的前十大特定法人淨未平倉變化',
  },
  {
    id: 'retail_oi', name: '散戶小台淨未平倉（推算）', short: '散戶小台OI', category: 'tw_chips', frequency: 'daily',
    subtitle: '散戶小台淨未平倉｜法人反推',
    unit: '口', decimals: 0, sources: [{ provider: 'taifex', symbol: 'MXF_RETAIL_OI' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line',
    note: '推算值：−（三大法人小台淨未平倉合計）。常被當作反向指標：散戶大量偏多時需留意',
  },
  {
    id: 'retail_oi_chg', name: '散戶小台淨未平倉增減（推算）', short: '散戶增減', category: 'tw_chips', frequency: 'daily',
    unit: '口', decimals: 0, sources: [{ provider: 'taifex', symbol: 'MXF_RETAIL_OI' }], transform: 'diff',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, derivedFrom: 'retail_oi', flow: true,
    chart: 'histogram', note: '與前一交易日相比的散戶小台淨未平倉變化',
  },
  {
    id: 'net_foreign', name: '外資買賣超（上市）', short: '外資買賣超', category: 'tw_chips', frequency: 'daily',
    unit: '億', decimals: 2, sources: [{ provider: 'twse_chips', symbol: 'FOREIGN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, flow: true, chart: 'histogram',
    note: '外資及陸資＋外資自營商買賣差額（億元，上市市場）',
  },
  {
    id: 'net_trust', name: '投信買賣超（上市）', short: '投信買賣超', category: 'tw_chips', frequency: 'daily',
    unit: '億', decimals: 2, sources: [{ provider: 'twse_chips', symbol: 'TRUST' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, flow: true, chart: 'histogram',
    note: '投信買賣差額（億元，上市市場）；季底常有作帳行情',
  },
  {
    id: 'net_dealer', name: '自營商買賣超（上市）', short: '自營商買賣超', category: 'tw_chips', frequency: 'daily',
    unit: '億', decimals: 2, sources: [{ provider: 'twse_chips', symbol: 'DEALER' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, flow: true, chart: 'histogram',
    note: '自營商（自行買賣＋避險）買賣差額（億元）；避險部位多與權證、期權相關',
  },
  {
    id: 'margin_balance', name: '融資餘額（上市）', short: '融資餘額', category: 'tw_chips', frequency: 'daily',
    unit: '億', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'MARGIN_BALANCE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line',
    note: '上市融資金額今日餘額（億元）；餘額持續創高代表散戶槓桿累積',
  },
  {
    id: 'margin_ratio', name: '大盤融資維持率（上市，推算）', short: '融資維持率', category: 'tw_chips', frequency: 'daily',
    subtitle: '融資擔保維持率｜140% 斷頭',
    unit: '%', decimals: 2, sources: [{ provider: 'twse_chips', symbol: 'MARGIN_RATIO' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line',
    refLines: [
      { value: 130, label: '追繳 130%' },
      { value: 140, label: '警戒 140%' },
      { value: 170, label: '過熱 170%' },
    ],
    zones: [
      { max: 130, label: '低於追繳線' },
      { max: 140, label: '斷頭警戒區' },
      { max: 160, label: '偏低' },
      { max: 170, label: '正常' },
      { max: Infinity, label: '偏熱' },
    ],
    note: '推算值＝Σ(逐檔融資餘額×收盤價)÷融資金額，上市含ETF。跌破140%常伴隨斷頭賣壓、接近階段低點；不代表會立刻反彈',
  },
  {
    id: 'margin_etf_mv', name: 'ETF 融資市值（上市）', short: 'ETF融資市值', category: 'tw_chips', frequency: 'daily',
    unit: '億', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'MARGIN_ETF_MV' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: '代號 00 開頭（含槓桿、反向、期貨、主動式 ETF）的融資張數 × 收盤價（億元）；用來估「不含 ETF」的維持率範圍',
  },
  {
    id: 'margin_etf_lots', name: 'ETF 融資張數（上市）', short: 'ETF融資張數', category: 'tw_chips', frequency: 'daily',
    unit: '萬張', decimals: 2, sources: [{ provider: 'twse_chips', symbol: 'MARGIN_ETF_LOTS' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: 'ETF 融資今日餘額張數合計（萬張）',
  },
  {
    id: 'margin_stock_lots', name: '非 ETF 融資張數（上市）', short: '個股融資張數', category: 'tw_chips', frequency: 'daily',
    unit: '萬張', decimals: 2, sources: [{ provider: 'twse_chips', symbol: 'MARGIN_STOCK_LOTS' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: 'ETF 以外（股票等）融資今日餘額張數合計（萬張）',
  },
  {
    id: 'margin_chg', name: '融資餘額增減（上市）', short: '融資增減', category: 'tw_chips', frequency: 'daily',
    unit: '億', decimals: 2, sources: [{ provider: 'twse_chips', symbol: 'MARGIN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, flow: true, chart: 'histogram',
    note: '融資金額今日餘額 − 前日餘額（億元）；融資快速增加代表散戶槓桿升溫',
  },
  {
    id: 'sbl_sell_bal', name: '借券賣出餘額（上市）', short: '借券賣出餘額', category: 'tw_chips', frequency: 'daily',
    subtitle: '法人借股票放空、尚未回補的張數',
    unit: '萬張', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'SBL_SELL_BAL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line', bearish: true,
    note: '證交所逐檔借券賣出當日餘額加總（上市，萬張）。借券放空者幾乎都是外資／法人；餘額在跌勢後段暴增代表空方追空，反彈時須回補、也是軋空燃料',
  },
  {
    id: 'sbl_sell', name: '借券賣出（上市，當日）', short: '借券賣出', category: 'tw_chips', frequency: 'daily',
    unit: '萬張', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'SBL_SELL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, flow: true, bearish: true,
    note: '當日借券賣出張數（萬張）；限空令期間會被制度性壓低',
  },
  {
    id: 'sbl_return', name: '借券還券（上市，當日）', short: '借券還券', category: 'tw_chips', frequency: 'daily',
    unit: '萬張', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'SBL_RETURN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, flow: true,
    note: '當日借券賣出還券張數（萬張）＝空方回補',
  },
  {
    id: 'sbl_lend_bal', name: '借券餘額（上市）', short: '借券餘額', category: 'tw_chips', frequency: 'daily',
    subtitle: '借出去還沒還的股票總量（含已賣出與未賣出）',
    unit: '萬張', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'SBL_LEND_BAL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'line', bearish: true,
    note: '證交所借券系統＋證商/證金營業處所借券餘額合計（上市、含 ETF，萬張）。減去借券賣出餘額＝「已借未賣」：可能是準備放空的子彈，也可能是權證／期貨避險與套利用券，不能全算成看空',
  },
  {
    id: 'sbl_lend', name: '借券（上市，當日）', short: '借券', category: 'tw_chips', frequency: 'daily',
    unit: '萬張', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'SBL_LEND' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, flow: true, bearish: true,
    note: '當日新借出張數（萬張）',
  },
  {
    id: 'sbl_lend_ret', name: '借券還券（上市，當日，借貸）', short: '借貸還券', category: 'tw_chips', frequency: 'daily',
    unit: '萬張', decimals: 1, sources: [{ provider: 'twse_chips', symbol: 'SBL_LEND_RET' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, flow: true,
    note: '當日還給出借人的張數（萬張）',
  },
  {
    id: 'limit_up', name: '漲停家數（上市股票）', short: '漲停家數', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'twse_chips', symbol: 'LIMIT_UP' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'histogram', flow: true,
    note: '收盤漲停的上市普通股家數（不含 ETF、權證）；跌勢中漲停多於跌停常是止跌跡象',
  },
  {
    id: 'limit_down', name: '跌停家數（上市股票）', short: '跌停家數', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'twse_chips', symbol: 'LIMIT_DOWN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, chart: 'histogram', flow: true, bearish: true,
    note: '收盤跌停的上市普通股家數；暴增代表恐慌或斷頭賣壓，常在階段低點附近，但不一定是最後一天',
  },
  {
    id: 'advance', name: '上漲家數（上市股票）', short: '上漲家數', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'twse_chips', symbol: 'ADVANCE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: '上漲的上市普通股家數（含漲停）',
  },
  {
    id: 'decline', name: '下跌家數（上市股票）', short: '下跌家數', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'twse_chips', symbol: 'DECLINE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, bearish: true,
    note: '下跌的上市普通股家數（含跌停）',
  },
  // 上櫃（櫃買中心每日收盤行情推算；全部隱藏，只供「上櫃漲跌停家數監測」面板）
  {
    id: 'otc_limit_up', name: '漲停家數（上櫃股票）', short: '上櫃漲停', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'tpex_breadth', symbol: 'LIMIT_UP' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, flow: true,
    note: '收盤漲停的上櫃普通股家數（逐檔推算，不含 ETF、權證）',
  },
  {
    id: 'otc_limit_down', name: '跌停家數（上櫃股票）', short: '上櫃跌停', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'tpex_breadth', symbol: 'LIMIT_DOWN' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, flow: true, bearish: true,
    note: '收盤跌停的上櫃普通股家數（逐檔推算）；中小型股恐慌比上市更早、更劇烈',
  },
  {
    id: 'otc_advance', name: '上漲家數（上櫃股票）', short: '上櫃上漲', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'tpex_breadth', symbol: 'ADVANCE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true,
    note: '上漲的上櫃普通股家數（含漲停）',
  },
  {
    id: 'otc_decline', name: '下跌家數（上櫃股票）', short: '上櫃下跌', category: 'tw_chips', frequency: 'daily',
    unit: '家', decimals: 0, sources: [{ provider: 'tpex_breadth', symbol: 'DECLINE' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 5, hidden: true, bearish: true,
    note: '下跌的上櫃普通股家數（含跌停）',
  },
  // ── 台灣景氣（僅供參考，權重 0）──────────────────────
  // 回測（2026-10，claude/台灣景氣回測紀錄）：加進綜合分數都沒有增量；燈號含股價指數與 M1B，有循環論證 → 只看不計分
  {
    id: 'tw_signal', name: '台灣景氣對策信號（綜合分數）', short: '景氣燈號', category: 'tw_macro', frequency: 'monthly',
    subtitle: '國發會9項加總｜含股價，月底公布',
    unit: '分', decimals: 0, sources: [{ provider: 'tw_gov', symbol: 'NDC_SIGNAL' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 105, chart: 'line',
    // 分數是整數：區間界線放在 .5（16.5、22.5…），圖上的色帶邊界不會壓在某個月的點上
    zones: [
      { max: 16.5, label: '藍燈', color: '--lamp-blue' },
      { max: 22.5, label: '黃藍燈', color: '--lamp-yellowblue' },
      { max: 31.5, label: '綠燈', color: '--lamp-green' },
      { max: 37.5, label: '黃紅燈', color: '--lamp-yellowred' },
      { max: Infinity, label: '紅燈', color: '--lamp-red' },
    ],
    // 各燈號的分數門檻（右側標籤）：38 以上紅燈、32–37 黃紅、23–31 綠燈、17–22 黃藍、16 以下藍燈
    refLines: [
      { value: 38, label: '紅燈' },
      { value: 32, label: '黃紅燈' },
      { value: 23, label: '綠燈' },
      { value: 17, label: '黃藍燈' },
      { value: 16, label: '藍燈' },
    ],
    zoneStreak: true, rowReason: true, infoRule: TW_INFO_RULE,
    companion: { id: 'taiex', label: '加權指數' },
    note: '國發會 9 項指標各給 1–5 分加總：9–16 藍燈、17–22 黃藍、23–31 綠燈、32–37 黃紅、38–45 紅燈；9 項含股價指數與 M1B。回測（以公布日對齊）：紅燈之後 60 日加權平均仍 +5.0%、一年後 −1.8%（2010–2026，基準 +12.5%）；但同樣是「加權過去一年已漲 ≥20%」時，燈號熱不熱一年後幾乎一樣（+0.6% vs +1.2%，1998–2026）——一年後轉弱主要來自股價本身已大漲。僅供參考不計分',
  },
  {
    id: 'tw_exports', name: '台灣出口年增率（海關，美元）', short: '出口年增', category: 'tw_macro', frequency: 'monthly',
    subtitle: '海關出口｜每月最早的實際數據',
    unit: '%', decimals: 1, sources: [{ provider: 'tw_gov', symbol: 'MOF_EXPORTS' }], transform: 'yoy',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 85, chart: 'histogram',
    zones: [
      { max: 0, label: '衰退' },
      { max: Infinity, label: '成長' },
    ],
    refLines: [{ value: 0, label: '0%' }],
    zoneStreak: true, rowReason: true, infoRule: TW_INFO_RULE,
    note: '財政部海關出口總值（美元）的年增率，每月 7–9 日公布上月，是每月最早出來的實際數據；機械及運輸設備（含半導體、伺服器）占出口八成以上，和費半是同一個 AI 循環。回測：加進綜合分數沒有增量，僅供參考不計分',
  },
  {
    id: 'tw_orders', name: '台灣外銷訂單年增率（美元）', short: '外銷訂單', category: 'tw_macro', frequency: 'monthly',
    subtitle: '經濟部接單金額｜約領先出口1–3月',
    unit: '%', decimals: 1, sources: [{ provider: 'tw_gov', symbol: 'MOEA_ORDERS' }], transform: 'yoy',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 95, chart: 'histogram',
    zones: [
      { max: 0, label: '衰退' },
      { max: Infinity, label: '成長' },
    ],
    refLines: [{ value: 0, label: '0%' }],
    zoneStreak: true, rowReason: true, infoRule: TW_INFO_RULE,
    note: '經濟部外銷訂單金額（美元）的年增率，每月 20 日左右公布上月；接單到出貨約 1–3 個月，且四成五到五成在海外生產，不等於台灣出口。開放資料晚一個月，最新月份由新聞稿補上（金額到 0.1 億美元）。回測：「年增率加速」在 2010 年後對加權有利、1998–2009 年相反，不穩定。僅供參考不計分',
  },
  {
    id: 'tw_pmi', name: '台灣製造業採購經理人指數（PMI）', short: '製造業PMI', category: 'tw_macro', frequency: 'monthly',
    subtitle: '採購經理人指數｜50以上＝擴張',
    unit: '%', decimals: 1, sources: [{ provider: 'tw_gov', symbol: 'NDC_PMI' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 80, chart: 'line',
    zones: [
      { max: 50, label: '緊縮' },
      { max: Infinity, label: '擴張' },
    ],
    refLines: [{ value: 50, label: '榮枯線 50' }],
    zoneStreak: true, rowReason: true, infoRule: TW_INFO_RULE,
    note: '國發會委託中經院調查的製造業採購經理人指數（季調）：≥50 擴張、<50 緊縮，每月第 1 個工作日左右公布上月，是最早的問卷數據。回測 2012–2026：PMI<50 之後一年加權反而較好（+24.6%，≥50 時 +9.9%），景氣差時股價通常已先反映。僅供參考不計分',
  },
  {
    id: 'tw_m1b_m2', name: '台灣 M1B 年增率 − M2 年增率', short: 'M1B−M2', category: 'tw_macro', frequency: 'monthly',
    subtitle: '貨幣年增差｜正＝黃金交叉',
    unit: 'pp', decimals: 2, sources: [{ provider: 'tw_gov', symbol: 'CBC_M1B_M2' }], transform: 'none',
    market: false, rule: { kind: 'info' }, weight: 0, maxAgeDays: 95, chart: 'histogram',
    zones: [
      { max: 0, label: '死亡交叉' },
      { max: Infinity, label: '黃金交叉' },
    ],
    refLines: [{ value: 0, label: '0' }],
    zoneStreak: true, rowReason: true, infoRule: TW_INFO_RULE,
    note: '央行貨幣總計數（日平均）：M1B 年增率減 M2 年增率；正值＝黃金交叉，代表資金從定存移到活存，散戶常稱「資金行情」。M1B 也是景氣燈號的構成項目，會跟著股市成交額變動。回測（之後一年加權）：黃金交叉時 +7.2%、死亡交叉時反而 +24.4%（2010–2026；1998–2009 年也是死亡交叉較好），「資金行情」說法沒有數據支持。僅供參考不計分',
  },
];

export const INDICATOR_MAP: Record<string, IndicatorDef> = Object.fromEntries(
  INDICATORS.map((d) => [d.id, d]),
);

export function getIndicator(id: string): IndicatorDef {
  const def = INDICATOR_MAP[id];
  if (!def) throw new Error(`未知指標：${id}`);
  return def;
}

/** 來源的人類可讀網址 */
export function sourceUrl(spec: SourceSpec): string {
  switch (spec.provider) {
    case 'yahoo':
    case 'yahoo_adj':
      return `https://finance.yahoo.com/quote/${encodeURIComponent(spec.symbol)}`;
    case 'sse':
      return 'https://www.sse.net.cn/index/singleIndex?indexType=scfi';
    case 'finmind_rev':
      return `https://mops.twse.com.tw/mops/web/t05st10_ifrs?co_id=${spec.symbol}`;
    case 'fred':
      return `https://fred.stlouisfed.org/series/${spec.symbol}`;
    case 'tpex':
      return 'https://www.tpex.org.tw/openapi/'; // 官方 OpenAPI 文件（櫃買指數歷史資料）
    case 'twse':
      return 'https://www.twse.com.tw/zh/';
    case 'taifex':
      if (spec.symbol === 'TXO_FOREIGN_NET') return 'https://www.taifex.com.tw/cht/3/callsAndPutsDate';
      if (spec.symbol === 'TX_TOP10_SPECIFIC') return 'https://www.taifex.com.tw/cht/3/largeTraderFutQry';
      return 'https://www.taifex.com.tw/cht/3/futContractsDate';
    case 'twse_chips':
      return 'https://www.twse.com.tw/zh/';
    case 'tpex_breadth':
      return 'https://www.tpex.org.tw/zh-tw/mainboard/trading/info/mi-pricing.html';
    case 'naver_kr':
      return 'https://m.stock.naver.com/domestic/index/KOSPI/total';
    case 'tw_gov':
      return `https://data.gov.tw/dataset/${TW_GOV_DATASET_ID[spec.symbol]}`;
    case 'multpl':
      return `https://www.multpl.com/${MULTPL_PAGE[spec.symbol]}`;
    case 'factset':
      return 'https://insight.factset.com/topic/earnings';
    case 'twse_val':
      return 'https://www.twse.com.tw/zh/trading/statistics/index02.html';
    case 'msci_tw':
      return 'https://www.msci.com/indexes/index/915800';
    case 'nikkei':
      return `https://indexes.nikkei.co.jp/nkave/archives/data?list=${NIKKEI_LIST[spec.symbol]}`;
    case 'ecos':
      return 'https://ecos.bok.or.kr/';
    case 'kosis':
      return 'https://kosis.kr/statHtml/statHtml.do?orgId=343&tblId=DT_343_2010_S0034';
    case 'msci_kr':
      return 'https://www.msci.com/documents/10199/255599/msci-korea-index.pdf';
  }
}

/** 日經平均プロフィル ヒストリカルデータ的清單名稱 */
export const NIKKEI_LIST: Record<Extract<SourceSpec, { provider: 'nikkei' }>['symbol'], string> = {
  PER_INDEX: 'per',
  PER_WEIGHTED: 'per',
  PBR_INDEX: 'pbr',
  PBR_WEIGHTED: 'pbr',
  DY_INDEX: 'dividend',
}

/** multpl.com 頁面路徑（抓取時加 /table/by-month） */
export const MULTPL_PAGE: Record<Extract<SourceSpec, { provider: 'multpl' }>['symbol'], string> = {
  SP500_PE: 's-p-500-pe-ratio',
  SP500_PRICE: 's-p-500-historical-prices',
  SHILLER_PE: 'shiller-pe',
};

/** 政府資料開放平台資料集編號（抓取時用 API 查目前的下載網址） */
export const TW_GOV_DATASET_ID: Record<Extract<SourceSpec, { provider: 'tw_gov' }>['symbol'], number> = {
  NDC_SIGNAL: 6099,
  NDC_PMI: 6100,
  MOF_EXPORTS: 8380,
  MOEA_ORDERS: 6845,
  CBC_M1B_M2: 6024,
  CBC_GOV10Y: 10840,
};

export const PROVIDER_LABEL: Record<SourceSpec['provider'], string> = {
  yahoo: 'Yahoo Finance',
  yahoo_adj: 'Yahoo Finance（除權息還原）',
  sse: '上海航運交易所（SCFI，最新兩期）',
  finmind_rev: 'FinMind（公開資訊觀測站月營收）',
  fred: 'FRED（St. Louis Fed）',
  tpex: '櫃買中心 TPEx',
  twse: '臺灣證交所 TWSE',
  taifex: '臺灣期交所 TAIFEX',
  twse_chips: '臺灣證交所 TWSE',
  tpex_breadth: '櫃買中心 TPEx（上櫃每日收盤行情）',
  naver_kr: 'Naver Pay 證券（韓國交易所資料）',
  tw_gov: '政府資料開放平台（國發會／財政部／經濟部／央行）',
  multpl: 'multpl.com（Robert Shiller S&P 500 月資料）',
  factset: 'FactSet Insight（Earnings Insight 週報）',
  twse_val: '臺灣證交所 TWSE（證券市場統計概要月報）',
  msci_tw: 'MSCI（台灣指數 factsheet）',
  nikkei: '日經平均プロフィル（日經指數官網日次投資指標）',
  ecos: '韓國銀行 ECOS 經濟統計系統（KRX 月底值）',
  kosis: 'KOSIS 國家統計入口網（韓國交易所資料）',
  msci_kr: 'MSCI（韓國指數 factsheet）',
};
