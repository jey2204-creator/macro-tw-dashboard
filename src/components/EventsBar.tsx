import { useState } from 'react';
import { jumpTo } from '../lib/jump';
import { fmtScore, rangeText } from '../lib/outlookText';
import { GEO_TYPE_TEXT, geoAtText, geoCountdown, geoEndTaipei, geoIcon, geoStartAt, geoWhenText, recentGeo, upcomingGeo, type GeoEvent } from '../shared/geoEvents';
import { INDICATOR_MAP } from '../shared/indicators';
import {
  holidayCountdown,
  holidayHint,
  holidayId,
  holidaysEndSoon,
  holidayStartAt,
  holidayTitle,
  holidayWhenText,
  MARKET_TEXT,
  recentHolidays,
  upcomingHolidays,
  type HolidaySpan,
} from '../shared/marketHolidays';
import { eventRange, type IndicatorOutlook } from '../shared/outlook';
import { SIGNAL_LABEL, type Regime } from '../shared/regime';
import { scorecardHistory, scorecardKey, verdictOf, type ScorecardFile, type ScoreRecord } from '../shared/scorecard';
import {
  agoText,
  countdownText,
  RELEASE_KINDS,
  recentReleases,
  releaseAt,
  scheduleEndsSoon,
  taipeiParts,
  upcomingReleases,
  whenText,
  type ReleaseKind,
  type ScheduledRelease,
} from '../shared/schedule';

/** 頁首：接下來 14 天的總經公布（美國＋台灣）＋每一場最好／最壞會讓總分變多少；重大事件（APEC、G20、關稅期限、選舉、GTC…）與美股／台股休市日一併列出、不計分 */
export function EventsBar({
  regime,
  outlooks,
  now,
  onSelect,
  scorecard = null,
  icsPath = 'data/macro-events.ics',
}: {
  regime: Regime;
  outlooks: Record<string, IndicatorOutlook>;
  now: Date;
  onSelect: (id: string) => void;
  /** 公布前預估 vs 公布後實際（選用） */
  scorecard?: ScorecardFile | null;
  /** 行事曆檔路徑（含網站 base） */
  icsPath?: string;
}) {
  const [all, setAll] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [showHist, setShowHist] = useState(false);
  const days = all ? 60 : 14;
  const list = upcomingReleases(now, days);
  // GDPNow 更新頻繁：只列最近一次，避免洗版
  const firstNow = list.find((r) => r.kind === 'gdpnow');
  const shown = list.filter((r) => RELEASE_KINDS[r.kind].importance === 'high' || r === firstNow);
  // 重大事件（人工清單）：和公布日程依時間混排；沒有精確時刻，排在當天最前面
  const rows: Row[] = [
    ...shown.map((r): Row => ({ at: releaseAt(r), r })),
    ...upcomingGeo(now, days).map((g): Row => ({ at: geoStartAt(g), g })),
    // 休市／提早收盤（交易所公告）：當地日期，排在當天最前面
    ...upcomingHolidays(now, days).map((h): Row => ({ at: holidayStartAt(h), h })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  // 過去 5 天已公布（預設收起）：同樣的列、灰字、日期早的在上面（接著就是「接下來」）；GDPNow 只留最後一次
  const pastList = recentReleases(now, PAST_DAYS);
  const lastNow = pastList.filter((r) => r.kind === 'gdpnow').at(-1);
  const pastRows: Row[] = [
    ...pastList.filter((r) => RELEASE_KINDS[r.kind].importance === 'high' || r === lastNow).map((r): Row => ({ at: releaseAt(r), r })),
    ...recentGeo(now, PAST_DAYS).map((g): Row => ({ at: geoStartAt(g), g })),
    ...recentHolidays(now, PAST_DAYS).map((h): Row => ({ at: holidayStartAt(h), h })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const renderRow = (row: Row, past = false) =>
    row.r ? (
      <EventRow
        key={`${row.r.kind}-${row.r.date}`}
        r={row.r}
        regime={regime}
        outlooks={outlooks}
        now={now}
        onSelect={onSelect}
        past={past}
        rec={past ? (scorecard?.records[scorecardKey(row.r)] ?? null) : null}
      />
    ) : row.g ? (
      <GeoRow key={row.g.id} g={row.g} now={now} past={past} />
    ) : (
      <HolidayRow key={holidayId(row.h)} h={row.h} now={now} past={past} />
    );
  const holEnd = holidaysEndSoon(now);
  const stale = (Object.keys(RELEASE_KINDS) as ReleaseKind[])
    .map((k) => ({ k, end: scheduleEndsSoon(k, now) }))
    .filter((x) => x.end);

  const icsHttps = typeof window !== 'undefined' ? new URL(icsPath, window.location.href).href : icsPath;
  const webcal = icsHttps.replace(/^https?:/, 'webcal:');

  return (
    <section className="events" aria-label="接下來的總經公布">
      <div className="events-head">
        <span className="label">📅 接下來 {days} 天公布</span>
        <span className="events-tools">
          <a className="linkbtn" href={webcal} title="手機行事曆訂閱：自動同步日程與門檻，公布前 30 分鐘提醒">
            訂閱行事曆
          </a>
          <a className="linkbtn" href={icsPath} download="macro-events.ics">
            下載 .ics
          </a>
        </span>
      </div>
      {(pastRows.length > 0 || scorecard) && (
        <div className="events-past">
          <div className="events-past-tools">
            {pastRows.length > 0 && (
              <button type="button" className="events-past-toggle" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>
                {showPast ? '▾' : '▸'} 過去 {PAST_DAYS} 天已公布（{pastRows.length} 筆）
              </button>
            )}
            {scorecard && (
              <button type="button" className="events-past-toggle" aria-expanded={showHist} onClick={() => setShowHist(!showHist)}>
                {showHist ? '▾' : '▸'} 📊 預估命中紀錄（{histLabel(scorecard, now)}）
              </button>
            )}
          </div>
          {showPast && <ul className="events-list ev-past-list">{pastRows.map((row) => renderRow(row, true))}</ul>}
          {showHist && scorecard && <ScoreHistory card={scorecard} now={now} />}
        </div>
      )}
      {rows.length === 0 ? (
        <p className="muted small">這段期間沒有排定的公布</p>
      ) : (
        <ul className="events-list">{rows.map((row) => renderRow(row))}</ul>
      )}
      <div className="events-foot small muted">
        <button type="button" className="linkbtn" onClick={() => setAll(!all)}>
          {all ? '只看 14 天' : '看 60 天'}
        </button>
        <span>台北時間；區間＝這次公布最好／最壞情況下的總分（只算這一項，美債、美元會另外反應）；台灣指標僅供參考；ADP、密大、零售銷售、財報季＝參考事件（不計分、不設提醒）；🌐＝重大事件（當地日期，人工清單、不計分）；🎤＝科技大會（台北時間）；📊＝NVIDIA 財報（台北時間）；🏛️＝美國國會聽證會（公開場列台北時間，閉門場只有美東日期）；📜＝美國晶片立法與出口管制（美國日期）；🇺🇸🇹🇼 休市＝交易所公告（美股為美東日期；颱風等臨時休市不在內）；「過去 5 天已公布」＝灰字、預設收起；計分事件列出公布前最後一次的預估區間 → 實際總分（✅ 落在區間內、⚠️ 區間外），並拆成「本項」（這次公布本身）與「其他」（同期美債、美元、股價等變動），從 2026-12 上線起累積，參考用</span>
      </div>
      {holEnd.length > 0 && (
        <p className="warn small">
          休市日清單即將用完：{holEnd.map((x) => `${MARKET_TEXT[x.market].name}（至 ${x.through}）`).join('、')}，請更新 config/market-holidays.json
        </p>
      )}
      {stale.length > 0 && (
        <p className="warn small">
          日程即將用完：{stale.map((x) => `${RELEASE_KINDS[x.k].name}（至 ${x.end}）`).join('、')}，請更新 src/shared/schedule.ts
        </p>
      )}
    </section>
  );
}

/** 「過去 N 天已公布」的天數 */
const PAST_DAYS = 5;

type Row =
  | { at: string; r: ScheduledRelease; g?: undefined; h?: undefined }
  | { at: string; g: GeoEvent; r?: undefined; h?: undefined }
  | { at: string; h: HolidaySpan; r?: undefined; g?: undefined };

/** 休市／提早收盤列：只提醒日期，不可點、不計分 */
function HolidayRow({ h, now, past = false }: { h: HolidaySpan; now: Date; past?: boolean }) {
  const cd = past ? agoText(h.end, now) : holidayCountdown(h, now);
  const t = holidayTitle(h);
  const hint = holidayHint(h);
  return (
    <li>
      <button type="button" className="event ev-ref ev-hol" title={hint}>
        <span className={`ev-cd${!past && (cd === '今天' || cd === '明天' || cd === '進行中') ? ' soon' : ''}`}>{cd}</span>
        <span className="ev-main">
          <span className="ev-name">
            {t.head}
            <span className="muted">｜{t.name}</span>
          </span>
          <span className="ev-when num">{holidayWhenText(h)}</span>
        </span>
        <span className="ev-impact small">
          <span className="muted">{past ? '已結束｜' : ''}不計分｜{hint}</span>
        </span>
      </button>
    </li>
  );
}

/** 重大事件列：沒有數字可算門檻，只提醒日期；點了跳到跨市場對照（事後看加權 K 棒上的 ■ 標記） */
function GeoRow({ g, now, past = false }: { g: GeoEvent; now: Date; past?: boolean }) {
  const cd = past ? agoText(geoEndTaipei(g), now) : geoCountdown(g, now);
  const atText = geoAtText(g);
  return (
    <li>
      <button type="button" className="event ev-geo" onClick={() => jumpTo('sec-cm')} title={g.note}>
        <span className={`ev-cd${!past && (cd === '今天' || cd === '明天' || cd === '進行中') ? ' soon' : ''}`}>{cd}</span>
        <span className="ev-main">
          <span className="ev-name">
            {geoIcon(g)} {g.name}
            <span className="muted">｜{GEO_TYPE_TEXT[g.type]}</span>
          </span>
          <span className="ev-when num">{atText ?? `${geoWhenText(g)}${g.tentative ? '（待確認）' : ''}`}</span>
        </span>
        <span className="ev-impact small">
          <span className="muted">{past ? '已結束｜' : ''}不計分{g.note ? `｜${g.note}` : ''}</span>
        </span>
      </button>
    </li>
  );
}

function EventRow({
  r,
  regime,
  outlooks,
  now,
  onSelect,
  past = false,
  rec = null,
}: {
  r: ScheduledRelease;
  regime: Regime;
  outlooks: Record<string, IndicatorOutlook>;
  now: Date;
  onSelect: (id: string) => void;
  /** 已公布：倒數改「N天前」、不算區間 */
  past?: boolean;
  /** 已公布事件的預估／實際紀錄 */
  rec?: ScoreRecord | null;
}) {
  const def = RELEASE_KINDS[r.kind];
  const range = past ? null : eventRange(regime, r, outlooks);
  // PPI、PCE、台灣指標：權重 0，公布不會改變總分
  const unscored = def.indicators.every((id) => (INDICATOR_MAP[id]?.weight ?? 0) === 0);
  const flips = range && (range.best.regime !== range.now.regime || range.worst.regime !== range.now.regime);
  const cd = past ? agoText(taipeiParts(releaseAt(r)).date, now) : countdownText(releaseAt(r), now);
  // 參考事件（ADP、密大、零售銷售、財報季）：網站沒有對應指標，不可點
  const target = def.indicators[0];
  return (
    <li>
      <button
        type="button"
        className={`event${target ? '' : ' ev-ref'}`}
        onClick={target ? () => onSelect(target) : undefined}
        title={def.hint}
      >
        <span className={`ev-cd${!past && (cd === '今天' || cd === '明天') ? ' soon' : ''}`}>{cd}</span>
        <span className="ev-main">
          <span className="ev-name">
            {def.name}
            {r.note && <span className="muted">｜{r.note}</span>}
          </span>
          <span className="ev-when num">{whenText(r)}</span>
        </span>
        <span className={`ev-impact small${flips ? ' flip' : ''}`}>
          {past ? (
            unscored || !target ? (
              <span className="muted">已公布｜不計分</span>
            ) : (
              <PastScore rec={rec} />
            )
          ) : range ? (
            `${flips ? '⚠️ 可能翻轉結論：' : ''}${rangeText(range)}`
          ) : (
            <span className="muted">{unscored ? `不計分${def.hint ? `｜${def.hint}` : ''}` : '—'}</span>
          )}
        </span>
      </button>
    </li>
  );
}

/** 已公布計分事件：公布前預估 → 實際 */
function PastScore({ rec }: { rec: ScoreRecord | null }) {
  if (!rec?.pre) return <span className="muted">已公布｜已計入總分（上線前公布，沒有預估紀錄），點看最新讀數</span>;
  const { pre, post } = rec;
  const lo = Math.min(pre.worst, pre.best);
  const hi = Math.max(pre.worst, pre.best);
  const est = Math.abs(hi - lo) < 0.005 ? fmtScore(lo) : `${fmtScore(lo)}～${fmtScore(hi)}`;
  if (!post)
    return (
      <span className="ev-score">
        預估 {est} → <span className="muted">⏳ 資料尚未進網站</span>
      </span>
    );
  const v = verdictOf(rec);
  const flipped = post.regime !== pre.nowRegime;
  return (
    <span className={`ev-score${v === 'out' ? ' out' : ''}`}>
      預估 {est} → 實際 <b className="num">{fmtScore(post.score)}</b>
      {v === 'in' ? ' ✅ 區間內' : ' ⚠️ 區間外'}
      {flipped && `｜🔄 ${SIGNAL_LABEL[pre.nowRegime]}→${SIGNAL_LABEL[post.regime]}`}
      <span className="muted">
        ｜本項 {fmtScore(post.own)}、其他 {fmtScore(post.others)}
      </span>
    </span>
  );
}

function histLabel(card: ScorecardFile, now: Date): string {
  const { stats } = scorecardHistory(card, now);
  return stats.done === 0 ? '尚無' : `✅ ${stats.hit}／⚠️ ${stats.miss}`;
}

/** 歷史命中紀錄：所有已有實際的事件（新→舊）＋統計 */
function ScoreHistory({ card, now }: { card: ScorecardFile; now: Date }) {
  const { done, stats } = scorecardHistory(card, now);
  return (
    <div className="ev-hist">
      {stats.done === 0 ? (
        <p className="small muted">
          還沒有完成的紀錄：計分事件公布、資料進網站後才會出現{stats.waiting > 0 ? `（目前 ⏳ ${stats.waiting} 筆等資料）` : ''}。
        </p>
      ) : (
        <p className="small ev-hist-sum">
          共 <b>{stats.done}</b> 次：✅ 區間內 <b>{stats.hit}</b>、⚠️ 區間外 <b>{stats.miss}</b>（命中 {Math.round((stats.hit / stats.done) * 100)}%）{'；'}🔄 結論翻轉 {stats.flips} 次{stats.waiting > 0 ? `；⏳ ${stats.waiting} 筆等資料` : ''}
        </p>
      )}
      {done.length > 0 && (
        <ul className="events-list">
          {done.map((r) => (
            <li key={`${r.kind}@${r.releaseAt || r.date}`} className="ev-hist-row">
              <span className="ev-hist-head">
                <span className="num">{histDate(r)}</span> {RELEASE_KINDS[r.kind].name}
              </span>
              <span className="ev-impact small">
                <PastScore rec={r} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="small muted">
        ⚠️ 區間外不一定是預估錯：先看「其他」——同期美債、美元、股價變動大時，總分會被推出區間；「本項」才是這次公布本身的影響。
      </p>
    </div>
  );
}

function histDate(r: ScoreRecord): string {
  const d = r.releaseAt ? taipeiParts(r.releaseAt).date : r.date;
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
}
