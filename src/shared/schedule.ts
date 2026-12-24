import { daysBetween, todayInTaipei } from './dates';

/**
 * 美國總經數據官方公布日程（下次公布日、倒數、本週事件、行事曆檔）。
 *
 * 來源（2026-10-15 查證，官方網站公布的排程）：
 *  - CPI、PPI、就業報告（非農＋失業率）：BLS https://www.bls.gov/schedule/news_release/cpi.htm、ppi.htm、empsit.htm
 *  - GDP、PCE（Personal Income and Outlays，與 GDP 同日）：BEA https://www.bea.gov/news/schedule/full（2027 年見 next-year）
 *  - FOMC：Fed https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm（會議日為暫定，前一次會議確認）
 *    2026-12-04 查證：Fed 2026-11-12 公布 2027 年修訂版（monetary20261112a）——10/26–27 改為策略會議、不公布決議；
 *    原訂 12/7–8 提前到 11/16–17；下一場 2028-01-25～26。
 *    2026-12-10 查證（行事曆頁 Last Update 2026-12-09）：2027 年註腳標示 3、6、9、11 月場附經濟預測（SEP），
 *    「unless otherwise decided by the Committee」；2028-01 那場尚未標示
 *  - GDPNow：Atlanta Fed https://www.atlantafed.org/research-and-data/data/gdpnow「Release Dates」表（只公布到年底）
 *    2026-12-24 查證：官方已列出 2027 全年，GDPNow 只到 2027-12-22；時間為來源數據的公布時間（GDPNow 通常數小時內更新）。
 *    官方表 10/28 那列印成「Initial nowcast of 2027:Q3」，同列是 Q3 GDP 初值、前一列 10/27 已是 Q3 最終預估，
 *    判斷為官方筆誤，這裡記為 Q4 首次預估
 *
 * 時間一律為**美東當地時間**，換算台北時間時自動處理夏令時間
 * （2026-11-01 起冬令：08:30 ET = 台北 21:30；14:00 ET = 台北 03:00）。
 *
 * 台灣（tz: 'TW'，時間為台北時間）：主計總處「預告統計資料發布時間表」
 * https://www.stat.gov.tw/News_NoticeCalendar.aspx?n=3717（2026-10-19 查證，各機關 2026-10～2027-09）
 *  - 景氣對策信號（國發會）16:00、海關進出口貿易初步統計（財政部）16:00、外銷訂單統計（經濟部）16:00、
 *    台灣採購經理人指數（國發會）16:00、貨幣總計數（央行）16:20
 *  - 時間表寫「X日以前」者以該日為準並標「最晚」（PMI 通常在每月第 1 個工作日公布）
 *
 * 參考事件（reference: true；2026-11-26 查證）：網站沒有對應指標、不計分、行事曆不設提醒，只提醒「這幾天波動會放大」
 *  - ADP 就業報告（小非農）：ADP Research 發布行事曆 https://adpemploymentreport.com/（08:15 ET）
 *  - 密大消費者信心／通膨預期初值：University of Michigan Surveys of Consumers「Release Dates」
 *    https://data.sca.isr.umich.edu/survey-info.php（10:00 ET；只列初值，終值兩週後公布、變動通常小）
 *  - 零售銷售（Advance Monthly Retail Trade）：Census https://www.census.gov/retail/release_schedule.html（08:30 ET）
 *  - 美股財報季開跑：以摩根大通（JPM）財報日為準（公司公告，約 06:45 ET 發布），當週大型銀行陸續公布
 *
 * 每年 10 月左右官方會公布隔年日程；GDPNow 清單較短，到期前 UI 會顯示「日程待更新」。
 */

export type ReleaseKind =
  | 'cpi'
  | 'ppi'
  | 'jobs'
  | 'gdp'
  | 'pce'
  | 'fomc'
  | 'fomc_strategy'
  | 'gdpnow'
  | 'adp'
  | 'umich'
  | 'retail'
  | 'earnings'
  | 'tw_signal'
  | 'tw_exports'
  | 'tw_orders'
  | 'tw_pmi'
  | 'tw_money';

export interface ReleaseKindDef {
  kind: ReleaseKind;
  /** 顯示名稱 */
  name: string;
  /** 受影響的指標 id（會改變這些指標的判斷） */
  indicators: string[];
  /** 重要性：high 會出現在頁首事件列的醒目位置並加入行事曆提醒 */
  importance: 'high' | 'low';
  source: string;
  /** 台灣的公布（台北時間、不計分）；預設美國 */
  region?: 'us' | 'tw';
  /** 參考事件：網站沒有對應指標（indicators 為空）、不計分；事件列不可點、行事曆不設提醒 */
  reference?: true;
  /** 事件列第二行的一句話說明（參考事件用） */
  hint?: string;
  /** 不定期事件（FOMC 策略會議）：清單用完不提示「日程即將用完」 */
  irregular?: true;
}

export const RELEASE_KINDS: Record<ReleaseKind, ReleaseKindDef> = {
  cpi: { kind: 'cpi', name: 'CPI 消費者物價', indicators: ['cpi', 'core_cpi'], importance: 'high', source: 'BLS' },
  ppi: { kind: 'ppi', name: 'PPI 生產者物價', indicators: ['ppi', 'core_ppi'], importance: 'high', source: 'BLS' },
  jobs: { kind: 'jobs', name: '就業報告（非農／失業率）', indicators: ['nfp', 'unrate'], importance: 'high', source: 'BLS' },
  gdp: { kind: 'gdp', name: 'GDP', indicators: ['gdp'], importance: 'high', source: 'BEA' },
  pce: { kind: 'pce', name: 'PCE 物價（個人所得與支出）', indicators: ['pce', 'core_pce'], importance: 'high', source: 'BEA' },
  fomc: { kind: 'fomc', name: 'FOMC 利率決議', indicators: ['fed'], importance: 'high', source: 'Federal Reserve' },
  fomc_strategy: {
    kind: 'fomc_strategy',
    name: 'FOMC 策略會議',
    indicators: [],
    importance: 'high',
    source: 'Federal Reserve',
    reference: true,
    irregular: true,
    hint: '只討論貨幣政策策略，不公布利率決議；2027 年利率決議只有 7 次',
  },
  gdpnow: { kind: 'gdpnow', name: 'GDPNow 更新', indicators: ['gdpnow'], importance: 'low', source: 'Atlanta Fed' },
  adp: {
    kind: 'adp',
    name: 'ADP 就業（小非農）',
    indicators: [],
    importance: 'high',
    source: 'ADP Research',
    reference: true,
    hint: '民間薪資單統計，週五非農的前哨；與非農常不同向，只看大幅意外',
  },
  umich: {
    kind: 'umich',
    name: '密大消費者信心／通膨預期',
    indicators: [],
    importance: 'high',
    source: 'University of Michigan',
    reference: true,
    hint: '看 1 年、5 年通膨預期：升高＝Fed 更難降息',
  },
  retail: {
    kind: 'retail',
    name: '零售銷售',
    indicators: [],
    importance: 'high',
    source: 'Census Bureau',
    reference: true,
    hint: '消費約占美國 GDP 七成；太強＝降息預期降溫、太弱＝擔心衰退',
  },
  earnings: {
    kind: 'earnings',
    name: '美股財報季開跑',
    indicators: [],
    importance: 'high',
    source: 'JPMorganChase',
    reference: true,
    hint: '摩根大通領頭，之後 3～4 週個股波動放大；台股看台積電法說',
  },
  tw_signal: { kind: 'tw_signal', name: '台灣景氣燈號', indicators: ['tw_signal'], importance: 'high', source: '國發會', region: 'tw' },
  tw_exports: { kind: 'tw_exports', name: '台灣出口', indicators: ['tw_exports'], importance: 'high', source: '財政部', region: 'tw' },
  tw_orders: { kind: 'tw_orders', name: '台灣外銷訂單', indicators: ['tw_orders'], importance: 'high', source: '經濟部', region: 'tw' },
  tw_pmi: { kind: 'tw_pmi', name: '台灣製造業PMI', indicators: ['tw_pmi'], importance: 'high', source: '國發會／中經院', region: 'tw' },
  tw_money: { kind: 'tw_money', name: '台灣M1B／M2', indicators: ['tw_m1b_m2'], importance: 'low', source: '央行', region: 'tw' },
};

export interface ScheduledRelease {
  kind: ReleaseKind;
  /** 美東公布日 YYYY-MM-DD */
  date: string;
  /** 當地時間 HH:mm：美東；tz='TW' 時為台北時間 */
  timeET: string;
  /** 'TW'＝台灣的公布，timeET 為台北時間 */
  tz?: 'TW';
  /** 資料期間：月 YYYY-MM-01、季 YYYY-MM-01（季初），FOMC 為 null */
  period: string | null;
  /** 補充說明，例如「初值」 */
  note?: string;
  /** 時間為約略（GDPNow 通常在來源數據公布後數小時內更新） */
  approx?: boolean;
  /** 沒有公布時刻的全天事件（FOMC 策略會議）：只顯示美東日期，行事曆為全天事件 */
  allDay?: true;
}

const m = (y: number, mo: number) => `${y}-${String(mo).padStart(2, '0')}-01`;

/** [公布日, 參考月份] */
const CPI: [string, string][] = [
  ['2026-10-14', m(2026, 9)],
  ['2026-11-10', m(2026, 10)],
  ['2026-12-10', m(2026, 11)],
  ['2027-01-13', m(2026, 12)],
  ['2027-02-11', m(2027, 1)],
  ['2027-03-10', m(2027, 2)],
  ['2027-04-13', m(2027, 3)],
  ['2027-05-12', m(2027, 4)],
  ['2027-06-10', m(2027, 5)],
  ['2027-07-14', m(2027, 6)],
  ['2027-08-11', m(2027, 7)],
  ['2027-09-14', m(2027, 8)],
  ['2027-10-14', m(2027, 9)],
  ['2027-11-10', m(2027, 10)],
  ['2027-12-10', m(2027, 11)],
];

const PPI: [string, string][] = [
  ['2026-11-13', m(2026, 10)],
  ['2026-12-15', m(2026, 11)],
  ['2027-01-14', m(2026, 12)],
  ['2027-02-12', m(2027, 1)],
  ['2027-03-12', m(2027, 2)],
  ['2027-04-14', m(2027, 3)],
  ['2027-05-13', m(2027, 4)],
  ['2027-06-11', m(2027, 5)],
  ['2027-07-15', m(2027, 6)],
  ['2027-08-10', m(2027, 7)],
  ['2027-09-10', m(2027, 8)],
  ['2027-10-15', m(2027, 9)],
  ['2027-11-12', m(2027, 10)],
  ['2027-12-15', m(2027, 11)],
];

const JOBS: [string, string][] = [
  ['2026-11-06', m(2026, 10)],
  ['2026-12-04', m(2026, 11)],
  ['2027-01-08', m(2026, 12)],
  ['2027-02-05', m(2027, 1)],
  ['2027-03-05', m(2027, 2)],
  ['2027-04-02', m(2027, 3)],
  ['2027-05-07', m(2027, 4)],
  ['2027-06-04', m(2027, 5)],
  ['2027-07-02', m(2027, 6)],
  ['2027-08-06', m(2027, 7)],
  ['2027-09-03', m(2027, 8)],
  ['2027-10-08', m(2027, 9)],
  ['2027-11-05', m(2027, 10)],
  ['2027-12-03', m(2027, 11)],
];

/** [公布日, 季初, 初值／修正／確定] */
const GDP: [string, string, string][] = [
  ['2026-10-29', m(2026, 7), 'Q3 初值'],
  ['2026-11-25', m(2026, 7), 'Q3 修正值'],
  ['2026-12-23', m(2026, 7), 'Q3 確定值'],
  ['2027-01-28', m(2026, 10), 'Q4 初值'],
  ['2027-02-25', m(2026, 10), 'Q4 修正值'],
  ['2027-03-31', m(2026, 10), 'Q4 確定值'],
  ['2027-04-29', m(2027, 1), 'Q1 初值'],
  ['2027-05-27', m(2027, 1), 'Q1 修正值'],
  ['2027-06-25', m(2027, 1), 'Q1 確定值'],
  ['2027-07-29', m(2027, 4), 'Q2 初值'],
  ['2027-08-25', m(2027, 4), 'Q2 修正值'],
  ['2027-09-30', m(2027, 4), 'Q2 確定值'],
  ['2027-10-28', m(2027, 7), 'Q3 初值'],
  ['2027-11-24', m(2027, 7), 'Q3 修正值'],
  ['2027-12-22', m(2027, 7), 'Q3 確定值'],
];

/** PCE（BEA Personal Income and Outlays，2026-10-16 查證）：與 GDP 同日 08:30 ET；[公布日, 參考月份] */
const PCE: [string, string][] = [
  ['2026-10-29', m(2026, 9)],
  ['2026-11-25', m(2026, 10)],
  ['2026-12-23', m(2026, 11)],
  ['2027-01-28', m(2026, 12)],
  ['2027-02-25', m(2027, 1)],
  ['2027-03-31', m(2027, 2)],
  ['2027-04-29', m(2027, 3)],
  ['2027-05-27', m(2027, 4)],
  ['2027-06-25', m(2027, 5)],
  ['2027-07-29', m(2027, 6)],
  ['2027-08-25', m(2027, 7)],
  ['2027-09-30', m(2027, 8)],
  ['2027-10-28', m(2027, 9)],
  ['2027-11-24', m(2027, 10)],
  ['2027-12-22', m(2027, 11)],
];

/** FOMC 會議第二天（14:00 ET 公布決議）；true＝附經濟預測（SEP）、null＝Fed 尚未標示 */
const FOMC: [string, boolean | null][] = [
  ['2026-10-28', false],
  ['2026-12-09', true],
  ['2027-01-27', false],
  ['2027-03-17', true],
  ['2027-04-28', false],
  ['2027-06-09', true],
  ['2027-07-28', false],
  ['2027-09-15', true],
  ['2027-11-17', true],
  ['2028-01-26', null],
];

/** FOMC 策略會議（第二天；只討論貨幣政策策略、不公布決議）：[日期, 會議期間] */
const FOMC_STRATEGY: [string, string][] = [['2027-10-27', '10/26–27']];

/** 慣例一年 8 次例行會議；與慣例不同的年份在這裡註明（政策利率面板的 FOMC 說明列） */
export const FOMC_MEETINGS_PER_YEAR = 8;
export const FOMC_YEAR_NOTES: Record<number, string> = {
  2027: '7 次決議＋1 次策略會議（10/26–27，不決議）；年底那場提前到 11/16–17',
};

/** GDPNow 更新日（Atlanta Fed 公布的清單，只到年底；目前到 2027-12-22）：[日期, 時間, 預估的季度] */
const GDPNOW: [string, string, string, string?][] = [
  ['2026-10-15', '10:00', m(2026, 7)],
  ['2026-10-20', '08:30', m(2026, 7)],
  ['2026-10-27', '10:00', m(2026, 7)],
  ['2026-10-28', '08:30', m(2026, 7), 'Q3 最終預估'],
  ['2026-10-29', '08:30', m(2026, 10), 'Q4 首次預估'],
  ['2026-11-02', '10:00', m(2026, 10)],
  ['2026-11-04', '10:00', m(2026, 10)],
  ['2026-11-09', '10:00', m(2026, 10)],
  ['2026-11-17', '10:00', m(2026, 10)],
  ['2026-11-18', '08:30', m(2026, 10)],
  ['2026-11-25', '10:00', m(2026, 10)],
  ['2026-12-01', '10:00', m(2026, 10)],
  ['2026-12-08', '10:00', m(2026, 10)],
  ['2026-12-09', '10:00', m(2026, 10)],
  ['2026-12-16', '10:00', m(2026, 10)],
  ['2026-12-17', '08:30', m(2026, 10)],
  ['2026-12-23', '10:00', m(2026, 10)],
  // 2027 年（2026-12-24 查證官方 Release Dates 表，共 79 筆，到 12/22）
  ['2027-01-04', '10:00', m(2026, 10)],
  ['2027-01-05', '10:00', m(2026, 10)],
  ['2027-01-07', '10:00', m(2026, 10)],
  ['2027-01-08', '10:00', m(2026, 10)],
  ['2027-01-15', '10:00', m(2026, 10)],
  ['2027-01-20', '08:30', m(2026, 10)],
  ['2027-01-27', '10:00', m(2026, 10), 'Q4 最終預估'],
  ['2027-01-28', '08:30', m(2027, 1), 'Q1 首次預估'],
  ['2027-02-01', '10:00', m(2027, 1)],
  ['2027-02-04', '10:00', m(2027, 1)],
  ['2027-02-09', '10:00', m(2027, 1)],
  ['2027-02-17', '10:00', m(2027, 1)],
  ['2027-02-18', '08:30', m(2027, 1)],
  ['2027-02-25', '08:30', m(2027, 1)],
  ['2027-03-01', '10:00', m(2027, 1)],
  ['2027-03-09', '10:00', m(2027, 1)],
  ['2027-03-10', '10:00', m(2027, 1)],
  ['2027-03-16', '10:00', m(2027, 1)],
  ['2027-03-17', '08:30', m(2027, 1)],
  ['2027-03-25', '08:30', m(2027, 1)],
  ['2027-03-31', '08:30', m(2027, 1)],
  ['2027-04-01', '10:00', m(2027, 1)],
  ['2027-04-06', '10:00', m(2027, 1)],
  ['2027-04-08', '10:00', m(2027, 1)],
  ['2027-04-16', '10:00', m(2027, 1)],
  ['2027-04-20', '08:30', m(2027, 1)],
  ['2027-04-27', '08:30', m(2027, 1)],
  ['2027-04-28', '08:30', m(2027, 1), 'Q1 最終預估'],
  ['2027-04-29', '08:30', m(2027, 4), 'Q2 首次預估'],
  ['2027-05-03', '10:00', m(2027, 4)],
  ['2027-05-05', '10:00', m(2027, 4)],
  ['2027-05-10', '10:00', m(2027, 4)],
  ['2027-05-14', '10:00', m(2027, 4)],
  ['2027-05-18', '08:30', m(2027, 4)],
  ['2027-05-27', '08:30', m(2027, 4)],
  ['2027-06-01', '10:00', m(2027, 4)],
  ['2027-06-09', '10:00', m(2027, 4)],
  ['2027-06-16', '10:00', m(2027, 4)],
  ['2027-06-17', '08:30', m(2027, 4)],
  ['2027-06-25', '08:30', m(2027, 4)],
  ['2027-07-01', '10:00', m(2027, 4)],
  ['2027-07-07', '10:00', m(2027, 4)],
  ['2027-07-09', '10:00', m(2027, 4)],
  ['2027-07-16', '10:00', m(2027, 4)],
  ['2027-07-20', '08:30', m(2027, 4)],
  ['2027-07-28', '08:30', m(2027, 4), 'Q2 最終預估'],
  ['2027-07-29', '08:30', m(2027, 7), 'Q3 首次預估'],
  ['2027-08-02', '10:00', m(2027, 7)],
  ['2027-08-05', '10:00', m(2027, 7)],
  ['2027-08-09', '10:00', m(2027, 7)],
  ['2027-08-16', '10:00', m(2027, 7)],
  ['2027-08-17', '09:15', m(2027, 7)],
  ['2027-08-25', '08:30', m(2027, 7)],
  ['2027-09-01', '10:00', m(2027, 7)],
  ['2027-09-08', '10:00', m(2027, 7)],
  ['2027-09-10', '10:00', m(2027, 7)],
  ['2027-09-16', '10:00', m(2027, 7)],
  ['2027-09-21', '08:30', m(2027, 7)],
  ['2027-09-27', '08:30', m(2027, 7)],
  ['2027-09-30', '08:30', m(2027, 7)],
  ['2027-10-01', '10:00', m(2027, 7)],
  ['2027-10-06', '10:00', m(2027, 7)],
  ['2027-10-07', '10:00', m(2027, 7)],
  ['2027-10-15', '10:00', m(2027, 7)],
  ['2027-10-19', '08:30', m(2027, 7)],
  ['2027-10-27', '08:30', m(2027, 7), 'Q3 最終預估'],
  ['2027-10-28', '08:30', m(2027, 10), 'Q4 首次預估'],
  ['2027-11-01', '10:00', m(2027, 10)],
  ['2027-11-04', '10:00', m(2027, 10)],
  ['2027-11-08', '10:00', m(2027, 10)],
  ['2027-11-16', '10:00', m(2027, 10)],
  ['2027-11-17', '09:15', m(2027, 10)],
  ['2027-11-24', '10:00', m(2027, 10)],
  ['2027-12-01', '10:00', m(2027, 10)],
  ['2027-12-07', '10:00', m(2027, 10)],
  ['2027-12-08', '10:00', m(2027, 10)],
  ['2027-12-15', '10:00', m(2027, 10)],
  ['2027-12-16', '09:15', m(2027, 10)],
  ['2027-12-22', '10:00', m(2027, 10)],
];

/** ADP 就業報告（08:15 ET）：[公布日, 參考月份]；3/31、6/30 那兩次在月底公布當月 */
const ADP: [string, string][] = [
  ['2026-12-02', m(2026, 11)],
  ['2027-01-06', m(2026, 12)],
  ['2027-02-03', m(2027, 1)],
  ['2027-03-03', m(2027, 2)],
  ['2027-03-31', m(2027, 3)],
  ['2027-05-05', m(2027, 4)],
  ['2027-06-03', m(2027, 5)],
  ['2027-06-30', m(2027, 6)],
  ['2027-08-04', m(2027, 7)],
  ['2027-09-01', m(2027, 8)],
  ['2027-10-06', m(2027, 9)],
  ['2027-11-03', m(2027, 10)],
  ['2027-12-01', m(2027, 11)],
];

/** 密大消費者信心初值（10:00 ET）：[公布日, 調查月份＝當月] */
const UMICH: [string, string][] = [
  ['2026-12-04', m(2026, 12)],
  ['2027-01-08', m(2027, 1)],
  ['2027-02-12', m(2027, 2)],
  ['2027-03-12', m(2027, 3)],
  ['2027-04-09', m(2027, 4)],
  ['2027-05-07', m(2027, 5)],
  ['2027-06-11', m(2027, 6)],
  ['2027-07-16', m(2027, 7)],
  ['2027-08-13', m(2027, 8)],
  ['2027-09-10', m(2027, 9)],
  ['2027-10-08', m(2027, 10)],
  ['2027-11-05', m(2027, 11)],
  ['2027-12-03', m(2027, 12)],
];

/** 零售銷售（Census Advance Monthly Retail Trade，08:30 ET）：[公布日, 參考月份] */
const RETAIL: [string, string][] = [
  ['2026-12-16', m(2026, 11)],
  ['2027-01-15', m(2026, 12)],
  ['2027-02-17', m(2027, 1)],
  ['2027-03-16', m(2027, 2)],
  ['2027-04-16', m(2027, 3)],
  ['2027-05-14', m(2027, 4)],
  ['2027-06-16', m(2027, 5)],
  ['2027-07-16', m(2027, 6)],
  ['2027-08-16', m(2027, 7)],
  ['2027-09-16', m(2027, 8)],
  ['2027-10-15', m(2027, 9)],
  ['2027-11-16', m(2027, 10)],
  ['2027-12-15', m(2027, 11)],
];

/** 美股財報季開跑＝摩根大通財報日（約 06:45 ET 發布）：[日期, 哪一季的財報] */
const EARNINGS: [string, string][] = [
  ['2027-01-14', '2026 Q4 財報'],
  ['2027-04-13', '2027 Q1 財報'],
  ['2027-07-13', '2027 Q2 財報'],
  ['2027-10-12', '2027 Q3 財報'],
  ['2028-01-13', '2027 Q4 財報'],
];

/** 台灣景氣對策信號（國發會，16:00）：[公布日, 參考月份]；1 月資料在 3 月初公布 */
const TW_SIGNAL: [string, string][] = [
  ['2026-09-29', m(2026, 8)],
  ['2026-10-28', m(2026, 9)],
  ['2026-11-27', m(2026, 10)],
  ['2026-12-28', m(2026, 11)],
  ['2027-01-28', m(2026, 12)],
  ['2027-03-08', m(2027, 1)],
  ['2027-03-26', m(2027, 2)],
  ['2027-04-28', m(2027, 3)],
  ['2027-05-27', m(2027, 4)],
  ['2027-06-28', m(2027, 5)],
  ['2027-07-27', m(2027, 6)],
  ['2027-08-27', m(2027, 7)],
  ['2027-09-27', m(2027, 8)],
];

/** 海關進出口貿易初步統計（財政部，16:00） */
const TW_EXPORTS: [string, string][] = [
  ['2026-10-08', m(2026, 9)],
  ['2026-11-09', m(2026, 10)],
  ['2026-12-09', m(2026, 11)],
  ['2027-01-08', m(2026, 12)],
  ['2027-02-16', m(2027, 1)],
  ['2027-03-09', m(2027, 2)],
  ['2027-04-09', m(2027, 3)],
  ['2027-05-07', m(2027, 4)],
  ['2027-06-08', m(2027, 5)],
  ['2027-07-09', m(2027, 6)],
  ['2027-08-09', m(2027, 7)],
  ['2027-09-09', m(2027, 8)],
];

/** 外銷訂單統計（經濟部，16:00） */
const TW_ORDERS: [string, string][] = [
  ['2026-09-22', m(2026, 8)],
  ['2026-10-20', m(2026, 9)],
  ['2026-11-20', m(2026, 10)],
  ['2026-12-22', m(2026, 11)],
  ['2027-01-20', m(2026, 12)],
  ['2027-02-24', m(2027, 1)],
  ['2027-03-23', m(2027, 2)],
  ['2027-04-20', m(2027, 3)],
  ['2027-05-20', m(2027, 4)],
  ['2027-06-22', m(2027, 5)],
  ['2027-07-20', m(2027, 6)],
  ['2027-08-20', m(2027, 7)],
  ['2027-09-21', m(2027, 8)],
];

/** 台灣採購經理人指數（國發會／中經院，16:00）：[公布日, 參考月份, 時間表寫「X日以前」] */
const TW_PMI: [string, string, boolean][] = [
  ['2026-10-01', m(2026, 9), false],
  ['2026-11-03', m(2026, 10), true],
  ['2026-12-02', m(2026, 11), true],
  ['2027-01-05', m(2026, 12), true],
  ['2027-02-03', m(2027, 1), true],
  ['2027-03-10', m(2027, 2), true],
  ['2027-04-02', m(2027, 3), true],
  ['2027-05-05', m(2027, 4), true],
  ['2027-06-03', m(2027, 5), true],
  ['2027-07-05', m(2027, 6), true],
  ['2027-08-04', m(2027, 7), true],
  ['2027-09-03', m(2027, 8), true],
];

/** 貨幣總計數（央行，16:20）：[公布日, 參考月份, 時間表寫「X日以前」] */
const TW_MONEY: [string, string, boolean][] = [
  ['2026-09-23', m(2026, 8), false],
  ['2026-10-23', m(2026, 9), false],
  ['2026-11-23', m(2026, 10), false],
  ['2026-12-23', m(2026, 11), false],
  ['2027-01-22', m(2026, 12), false],
  ['2027-02-26', m(2027, 1), false],
  ['2027-03-23', m(2027, 2), true],
  ['2027-04-23', m(2027, 3), false],
  ['2027-05-24', m(2027, 4), false],
  ['2027-06-23', m(2027, 5), true],
  ['2027-07-23', m(2027, 6), false],
  ['2027-08-23', m(2027, 7), false],
  ['2027-09-23', m(2027, 8), true],
];

const tw = (kind: ReleaseKind, time: string) => ([date, period, byDate]: [string, string, boolean?]): ScheduledRelease => ({
  kind,
  date,
  timeET: time,
  tz: 'TW',
  period,
  note: byDate ? '最晚' : undefined,
});

export const SCHEDULE: ScheduledRelease[] = [
  ...CPI.map(([date, period]): ScheduledRelease => ({ kind: 'cpi', date, timeET: '08:30', period })),
  ...PPI.map(([date, period]): ScheduledRelease => ({ kind: 'ppi', date, timeET: '08:30', period })),
  ...JOBS.map(([date, period]): ScheduledRelease => ({ kind: 'jobs', date, timeET: '08:30', period })),
  ...GDP.map(([date, period, note]): ScheduledRelease => ({ kind: 'gdp', date, timeET: '08:30', period, note })),
  ...PCE.map(([date, period]): ScheduledRelease => ({ kind: 'pce', date, timeET: '08:30', period })),
  ...FOMC.map(([date, sep]): ScheduledRelease => ({
    kind: 'fomc',
    date,
    timeET: '14:00',
    period: null,
    note: sep ? '含經濟預測（SEP）' : undefined,
  })),
  ...FOMC_STRATEGY.map(([date, span]): ScheduledRelease => ({
    kind: 'fomc_strategy',
    date,
    timeET: '14:00',
    period: null,
    note: `${span}，不公布決議`,
    allDay: true,
  })),
  ...GDPNOW.map(([date, timeET, period, note]): ScheduledRelease => ({
    kind: 'gdpnow',
    date,
    timeET,
    period,
    note,
    approx: true,
  })),
  ...ADP.map(([date, period]): ScheduledRelease => ({ kind: 'adp', date, timeET: '08:15', period })),
  ...UMICH.map(([date, period]): ScheduledRelease => ({ kind: 'umich', date, timeET: '10:00', period, note: '初值' })),
  ...RETAIL.map(([date, period]): ScheduledRelease => ({ kind: 'retail', date, timeET: '08:30', period })),
  ...EARNINGS.map(([date, note]): ScheduledRelease => ({ kind: 'earnings', date, timeET: '06:45', period: null, note })),
  ...TW_SIGNAL.map(tw('tw_signal', '16:00')),
  ...TW_EXPORTS.map(tw('tw_exports', '16:00')),
  ...TW_ORDERS.map(tw('tw_orders', '16:00')),
  ...TW_PMI.map(tw('tw_pmi', '16:00')),
  ...TW_MONEY.map(tw('tw_money', '16:20')),
].sort((a, b) => releaseAt(a).localeCompare(releaseAt(b)));

/** 指定日期美東的 UTC 偏移（小時，負值），自動處理夏令時間 */
export function nyOffsetHours(date: string): number {
  // 用當地正午判斷，避開 02:00 切換時刻
  const probe = new Date(`${date}T16:00:00Z`);
  const name = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' })
    .formatToParts(probe)
    .find((p) => p.type === 'timeZoneName')?.value;
  const mm = name?.match(/GMT([+-]\d+)/);
  return mm ? Number(mm[1]) : -5;
}

/** 公布時間 ISO（UTC） */
export function releaseAt(r: Pick<ScheduledRelease, 'date' | 'timeET' | 'tz'>): string {
  if (r.tz === 'TW') return new Date(`${r.date}T${r.timeET}:00+08:00`).toISOString();
  const off = nyOffsetHours(r.date);
  const sign = off < 0 ? '-' : '+';
  const local = `${r.date}T${r.timeET}:00${sign}${String(Math.abs(off)).padStart(2, '0')}:00`;
  return new Date(local).toISOString();
}

/** 某指標最近一次已公布 */
export function lastReleaseFor(indicatorId: string, now: Date, schedule: readonly ScheduledRelease[] = SCHEDULE): ScheduledRelease | null {
  const t = now.getTime();
  return (
    schedule.filter((r) => RELEASE_KINDS[r.kind].indicators.includes(indicatorId) && Date.parse(releaseAt(r)) <= t).at(-1) ?? null
  );
}

/** 某指標的下一次公布（尚未到時間的第一筆） */
export function nextReleaseFor(indicatorId: string, now: Date, schedule: readonly ScheduledRelease[] = SCHEDULE): ScheduledRelease | null {
  const t = now.getTime();
  return (
    schedule.find((r) => RELEASE_KINDS[r.kind].indicators.includes(indicatorId) && Date.parse(releaseAt(r)) > t) ?? null
  );
}

/** now 之後 days 天內的公布（依時間排序） */
export function upcomingReleases(now: Date, days: number, schedule: readonly ScheduledRelease[] = SCHEDULE): ScheduledRelease[] {
  const t = now.getTime();
  const end = t + days * 86_400_000;
  return schedule.filter((r) => {
    const at = Date.parse(releaseAt(r));
    return at > t && at <= end;
  });
}

/** 過去 days 天（台北日期，含今天）內已公布的（依時間排序）：事件列「過去 N 天已公布」 */
export function recentReleases(now: Date, days: number, schedule: readonly ScheduledRelease[] = SCHEDULE): ScheduledRelease[] {
  const t = now.getTime();
  const today = todayInTaipei(now);
  return schedule.filter((r) => {
    const iso = releaseAt(r);
    return Date.parse(iso) <= t && daysBetween(taipeiParts(iso).date, today) <= days;
  });
}

/** 已過去的台北日期 → 「今天」「昨天」「N天前」 */
export function agoText(date: string, now: Date): string {
  const d = daysBetween(date, todayInTaipei(now));
  if (d <= 0) return '今天';
  if (d === 1) return '昨天';
  return `${d}天前`;
}

/** 某類日程最後一筆日期；距今少於 warnDays 天時 UI 提示「日程待更新」 */
export function scheduleEndsSoon(kind: ReleaseKind, now: Date, warnDays = 30, schedule: readonly ScheduledRelease[] = SCHEDULE): string | null {
  const last = schedule.filter((r) => r.kind === kind).at(-1);
  if (!last || RELEASE_KINDS[kind].irregular) return null;
  const today = todayInTaipei(now);
  return daysBetween(today, last.date) < warnDays ? last.date : null;
}

/** 台北時間 "MM/DD HH:mm" 與星期 */
export function taipeiParts(iso: string): { md: string; hm: string; dow: string; date: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const dowMap: Record<string, string> = { Sun: '日', Mon: '一', Tue: '二', Wed: '三', Thu: '四', Fri: '五', Sat: '六' };
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    md: `${get('month')}/${get('day')}`,
    hm: `${hour}:${get('minute')}`,
    dow: dowMap[get('weekday')] ?? '',
    date: `${get('year')}-${get('month')}-${get('day')}`,
  };
}

/** 倒數文字：今天／明天／N 天後（以台北日期計） */
export function countdownText(iso: string, now: Date): string {
  const d = daysBetween(todayInTaipei(now), taipeiParts(iso).date);
  if (d <= 0) return '今天';
  if (d === 1) return '明天';
  return `${d}天後`;
}

/** 顯示用：「11/10（二）21:30」 */
export function whenText(r: ScheduledRelease): string {
  if (r.allDay) {
    const dow = '日一二三四五六'[new Date(`${r.date}T12:00:00Z`).getUTCDay()];
    return `${r.date.slice(5, 7)}/${r.date.slice(8, 10)}（${dow}）美東日期`;
  }
  const p = taipeiParts(releaseAt(r));
  return `${p.md}（${p.dow}）${p.hm}${r.approx ? ' 後' : ''}`;
}


/** 政策利率面板的 FOMC 說明列：一年幾次、與慣例不同的年份、下次利率決議 */
export function fomcBrief(now: Date, schedule: readonly ScheduledRelease[] = SCHEDULE): { text: string; next: ScheduledRelease | null } {
  const next = nextReleaseFor('fed', now, schedule);
  const year = Number(todayInTaipei(now).slice(0, 4));
  const notes = Object.entries(FOMC_YEAR_NOTES)
    .filter(([y]) => Number(y) >= year)
    .map(([y, t]) => `${y} 年 ${t}`);
  const parts = [`FOMC 慣例一年 ${FOMC_MEETINGS_PER_YEAR} 次`, ...notes];
  if (next) parts.push(`下次決議 ${whenText(next)}・${countdownText(releaseAt(next), now)}${next.note?.includes('SEP') ? '・附 SEP' : ''}`);
  return { text: parts.join('｜'), next };
}
