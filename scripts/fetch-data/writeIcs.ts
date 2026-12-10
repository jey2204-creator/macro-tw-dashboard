import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { outlookPlain, rangeText } from '../../src/lib/outlookText';
import type { CalendarFile } from '../../src/shared/calendar';
import { addDays, todayInTaipei } from '../../src/shared/dates';
import { GEO_EVENTS, GEO_MARKER_ONLY, GEO_TYPE_TEXT, geoAtText, geoEnd, geoIcon, type GeoEvent } from '../../src/shared/geoEvents';
import { HOLIDAYS, holidayHint, holidayId, holidaySpans, holidayTitle, type HolidaySpan } from '../../src/shared/marketHolidays';
import { eventRange, outlooksFor } from '../../src/shared/outlook';
import { computeRegime, SIGNAL_LABEL } from '../../src/shared/regime';
import { RELEASE_KINDS, releaseAt, SCHEDULE, type ScheduledRelease } from '../../src/shared/schedule';
import type { SummaryFile } from '../../src/shared/types';

/**
 * 產生 public/data/macro-events.ics：美國重要總經公布（CPI、就業報告、GDP、FOMC）與台灣景氣指標公布。
 * 手機行事曆以 webcal:// 訂閱後會自動同步；每次資料更新都重寫描述中的門檻與總分影響。
 * 美國事件公布前 30 分鐘提醒；台灣事件（不計分）不設提醒，只列在行事曆上。
 * 參考事件（ADP、密大初值、零售銷售、美股財報季開跑）：不計分、不設提醒。
 * Fed「升息滿 120 天」等不需公布就會改變判斷的日子也列入。
 * 重大事件（config/geo-events.json：APEC、G20、川習會、關稅期限、選舉）以全天事件列入，不計分、不設提醒；
 * 有固定開始時刻的（at，例：GTC 主題演講）改列定時事件（2 小時），開始前 30 分鐘提醒。
 * 美股／台股休市與美股提早收盤（config/market-holidays.json）以全天事件列入（當地日期），不計分、不設提醒。
 */

const SITE = 'https://jey2204-creator.github.io/macro-tw-dashboard/';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545：每行最多 75 octets，續行以空白開頭 */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function buildIcs(opts: {
  summary: SummaryFile | null;
  calendar: CalendarFile | null;
  now: Date;
  schedule?: readonly ScheduledRelease[];
  geo?: readonly GeoEvent[];
  holidays?: readonly HolidaySpan[];
}): string {
  const { now } = opts;
  const today = todayInTaipei(now);
  const regime = opts.summary ? computeRegime(opts.summary, today) : null;
  const outlooks = regime ? outlooksFor(regime, now, opts.calendar) : {};
  const from = addDays(today, -14);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//macro-tw-dashboard//US and Taiwan macro releases//ZH-TW',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:總經公布（美國・台灣）＋重大事件＋休市日',
    'X-WR-TIMEZONE:Asia/Taipei',
    'X-PUBLISHED-TTL:PT6H',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
  ];
  const dtstamp = stamp(now.toISOString());

  for (const r of opts.schedule ?? SCHEDULE) {
    const kind = RELEASE_KINDS[r.kind];
    if (kind.importance !== 'high' || r.date < from) continue;
    const at = releaseAt(r);
    const desc: string[] = [];
    const isTw = kind.region === 'tw';
    const isNext = kind.indicators.some((id) => outlooks[id]?.release === r);
    if (kind.reference) {
      desc.push('參考事件：網站沒有對應指標，不計入總分、不設提醒。');
      if (kind.hint) desc.push(kind.hint);
    } else if (isTw) {
      desc.push('台灣景氣指標：僅供參考，不計入網站總分。');
    } else if (regime && isNext) {
      const range = eventRange(regime, r, outlooks);
      desc.push(`目前總分 ${regime.score.toFixed(2)}（${SIGNAL_LABEL[regime.signal]}）`);
      if (range) desc.push(`這次公布可能讓總分落在：${rangeText(range)}`);
      for (const id of kind.indicators) {
        const o = outlooks[id];
        if (o && o.release === r) desc.push('', outlookPlain(o, regime.score));
      }
      desc.push('', `門檻依 ${today} 資料計算，會隨每次更新改寫。`);
    } else {
      desc.push('門檻會在前一次公布後計算並同步到這裡。');
    }
    desc.push(`來源：${kind.source}｜${SITE}`);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${r.kind}-${r.date}@macro-tw-dashboard`,
      `DTSTAMP:${dtstamp}`,
      ...(r.allDay
        ? [`DTSTART;VALUE=DATE:${r.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(r.date, 1).replace(/-/g, '')}`]
        : [`DTSTART:${stamp(at)}`, 'DURATION:PT15M']),
      `SUMMARY:${esc(`${isTw ? '🇹🇼' : '🇺🇸'} ${kind.name}${r.note ? `（${r.note}）` : ''}`)}`,
      `DESCRIPTION:${esc(desc.join('\n'))}`,
      `URL:${SITE}`,
      ...(isTw || kind.reference
        ? []
        : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${kind.name} 30 分鐘後公布`)}`, 'TRIGGER:-PT30M', 'END:VALARM']),
      'END:VEVENT',
    );
  }

  // 重大事件：全天事件（當地日期），不計分、不設提醒；已結束超過 14 天的不列
  for (const g of opts.geo ?? GEO_EVENTS) {
    if (geoEnd(g) < from || GEO_MARKER_ONLY.includes(g.type)) continue;
    const desc = [`重大事件（${GEO_TYPE_TEXT[g.type]}）：僅供參考，不計入網站總分。日期為當地日期。`];
    if (g.note) desc.push(g.note);
    const atText = geoAtText(g);
    if (atText) desc.splice(1, 0, `開始：${atText}`);
    desc.push(`台股首個反應交易日（預估）：${g.react}`, `人工清單｜${SITE}`);
    lines.push(
      'BEGIN:VEVENT',
      `UID:geo-${g.id}@macro-tw-dashboard`,
      `DTSTAMP:${dtstamp}`,
      ...(g.at
        ? [`DTSTART:${stamp(new Date(g.at).toISOString())}`, 'DURATION:PT2H']
        : [`DTSTART;VALUE=DATE:${g.start.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(geoEnd(g), 1).replace(/-/g, '')}`]),
      `SUMMARY:${esc(`${geoIcon(g)} ${g.name}${g.tentative ? (g.at ? '（時間預估）' : '（日期待確認）') : ''}`)}`,
      `DESCRIPTION:${esc(desc.join('\n'))}`,
      `URL:${g.source ?? SITE}`,
      // 財報在台北清晨公布，不設提醒（免得半夜響）
      ...(g.at && g.type !== 'earnings' ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${g.name} 30 分鐘後開始`)}`, 'TRIGGER:-PT30M', 'END:VALARM'] : []),
      'END:VEVENT',
    );
  }

  // 休市／提早收盤：全天事件（當地日期），不計分、不設提醒；已結束超過 14 天的不列
  for (const h of opts.holidays ?? [...holidaySpans('us'), ...holidaySpans('tw')]) {
    if (h.end < from) continue;
    const t = holidayTitle(h);
    const src = HOLIDAYS[h.market].source;
    lines.push(
      'BEGIN:VEVENT',
      `UID:hol-${holidayId(h)}@macro-tw-dashboard`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${h.start.replace(/-/g, '')}`,
      `DTEND;VALUE=DATE:${addDays(h.end, 1).replace(/-/g, '')}`,
      `SUMMARY:${esc(`${t.head}（${t.name}）`)}`,
      `DESCRIPTION:${esc([`交易所公告的${h.kind === 'early' ? '提早收盤' : '休市'}日：僅供參考，不計入網站總分。`, holidayHint(h), `來源：${src}｜${SITE}`].join('\n'))}`,
      `URL:${SITE}`,
      'END:VEVENT',
    );
  }

  // Fed：升息／降息滿 120 天，不必開會判斷就會轉中性
  const fed = outlooks.fed?.policy?.holdNeutralFrom;
  if (fed) {
    const next = addDays(fed, 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:fed-window-${fed}@macro-tw-dashboard`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${fed.replace(/-/g, '')}`,
      `DTEND;VALUE=DATE:${next.replace(/-/g, '')}`,
      `SUMMARY:${esc('Fed 利率變動滿 120 天：若期間沒再調整，判斷轉中性')}`,
      `DESCRIPTION:${esc(`規則：與 120 天前比較。${SITE}`)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

export async function writeIcs(outDir: string, now = new Date()): Promise<number> {
  const summary = await readJson<SummaryFile>(path.join(outDir, 'summary.json'));
  const calendar = await readJson<CalendarFile>(path.join(outDir, 'calendar.json'));
  const ics = buildIcs({ summary, calendar, now });
  const file = path.join(outDir, 'macro-events.ics');
  await writeFile(`${file}.tmp`, ics);
  await rename(`${file}.tmp`, file);
  return (ics.match(/BEGIN:VEVENT/g) ?? []).length;
}
