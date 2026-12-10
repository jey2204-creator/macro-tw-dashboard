// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildIcs } from '../scripts/fetch-data/writeIcs';
import { EventsBar } from '../src/components/EventsBar';
import { pastEvents } from '../src/shared/eventMarkers';
import type { Regime } from '../src/shared/regime';
import { RELEASE_KINDS, SCHEDULE, fomcBrief, nextReleaseFor, scheduleEndsSoon, whenText } from '../src/shared/schedule';

afterEach(cleanup);

const at = (s: string) => new Date(`${s}+08:00`);
const regime = { score: 0, signal: 'neutral', items: [] } as unknown as Regime;

describe('FOMC 2027 修訂日程（Fed 2026-11-12 公布）', () => {
  const fomc = SCHEDULE.filter((r) => r.kind === 'fomc').map((r) => r.date);

  it('2027 年只有 7 次利率決議：10/27 不是決議日、年底場是 11/17、下一場 2028-01-26', () => {
    expect(fomc.filter((d) => d.startsWith('2027'))).toEqual([
      '2027-01-27',
      '2027-03-17',
      '2027-04-28',
      '2027-06-09',
      '2027-07-28',
      '2027-09-15',
      '2027-11-17',
    ]);
    expect(fomc).not.toContain('2027-10-27');
    expect(fomc).not.toContain('2027-12-08');
    expect(fomc.at(-1)).toBe('2028-01-26');
    // Fed 行事曆 2027 年註腳（2026-12-10 查證）：3、6、9、11 月場附 SEP；2028-01 尚未標示 → 不寫
    const sep2027 = ['2027-03-17', '2027-06-09', '2027-09-15', '2027-11-17'];
    for (const r of SCHEDULE.filter((x) => x.kind === 'fomc' && x.date >= '2027')) {
      if (sep2027.includes(r.date)) expect(r.note).toBe('含經濟預測（SEP）');
      else expect(r.note).toBeUndefined();
    }
    expect(SCHEDULE.find((r) => r.kind === 'fomc' && r.date === '2026-12-09')!.note).toBe('含經濟預測（SEP）');
  });

  it('9/15 之後的下一次 Fed 決議是 11/17（台北 11/18 03:00），不是 10/27', () => {
    const next = nextReleaseFor('fed', at('2027-09-20T09:00:00'))!;
    expect(next.date).toBe('2027-11-17');
    expect(whenText(next)).toBe('11/18（四）03:00');
    expect(scheduleEndsSoon('fomc', at('2027-11-01T09:00:00'))).toBeNull();
  });

  it('策略會議：參考事件、全天、不計分、不可點；不會變成 K 棒公布日標記', () => {
    const def = RELEASE_KINDS.fomc_strategy;
    expect(def.indicators).toEqual([]);
    expect(def.reference).toBe(true);
    const s = SCHEDULE.filter((r) => r.kind === 'fomc_strategy');
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ date: '2027-10-27', allDay: true });
    expect(whenText(s[0]!)).toBe('10/27（三）美東日期');
    expect(pastEvents('2027-12-01').some((e) => e.releaseDate === '2027-10-27' && e.kind === 'fomc')).toBe(false);

    const onSelect = vi.fn();
    render(<EventsBar regime={regime} outlooks={{}} now={at('2027-10-20T09:00:00')} onSelect={onSelect} />);
    const row = screen.getByText(/FOMC 策略會議/).closest('button')!;
    expect(row.className).toContain('ev-ref');
    expect(row.textContent).toContain('不公布決議');
    expect(row.textContent).toContain('不計分｜');
    fireEvent.click(row);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.queryByText(/FOMC 利率決議/)).toBeNull();
    expect(screen.queryByText(/日程即將用完：.*FOMC 策略會議/)).toBeNull();
  });

  it('行事曆：策略會議是全天事件、沒有提醒；11/17 決議有提醒', () => {
    const ics = buildIcs({ now: at('2027-10-20T09:00:00'), summary: null, calendar: null });
    const ev = (uid: string) => ics.split('BEGIN:VEVENT').find((b) => b.includes(`UID:${uid}@`))!;
    const st = ev('fomc_strategy-2027-10-27');
    expect(st).toContain('DTSTART;VALUE=DATE:20271027');
    expect(st).toContain('DTEND;VALUE=DATE:20271028');
    expect(st).not.toContain('BEGIN:VALARM');
    const nov = ev('fomc-2027-11-17');
    expect(nov).toContain('DTSTART:20271117T190000Z');
    expect(nov).toContain('BEGIN:VALARM');
    expect(ics).not.toContain('UID:fomc-2027-12-08@');
    expect(ics).not.toContain('UID:fomc-2027-10-27@');
  });

  it('政策利率面板說明列：一年 8 次、2027 例外、下次決議與倒數', () => {
    const b = fomcBrief(at('2026-12-04T16:45:00'));
    expect(b.text).toBe(
      'FOMC 慣例一年 8 次｜2027 年 7 次決議＋1 次策略會議（10/26–27，不決議）；年底那場提前到 11/16–17｜下次決議 12/10（四）03:00・6天後・附 SEP',
    );
    // 2028 年起不再提 2027 的例外
    expect(fomcBrief(at('2028-01-05T09:00:00')).text).toBe('FOMC 慣例一年 8 次｜下次決議 01/27（四）03:00・22天後');
  });
});
