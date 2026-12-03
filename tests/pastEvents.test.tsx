// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EventsBar } from '../src/components/EventsBar';
import { recentGeo, upcomingGeo, type GeoEvent } from '../src/shared/geoEvents';
import { recentHolidays, upcomingHolidays } from '../src/shared/marketHolidays';
import type { Regime } from '../src/shared/regime';
import { agoText, recentReleases, releaseAt, upcomingReleases, type ScheduledRelease } from '../src/shared/schedule';

const at = (s: string) => new Date(`${s}+08:00`);
const regime = { score: 0, signal: 'neutral', items: [] } as unknown as Regime;
afterEach(cleanup);

describe('事件列：過去 5 天已公布', () => {
  it('agoText：今天／昨天／N天前', () => {
    const now = at('2026-12-03T08:00:00');
    expect(agoText('2026-12-03', now)).toBe('今天');
    expect(agoText('2026-12-02', now)).toBe('昨天');
    expect(agoText('2026-11-28', now)).toBe('5天前');
  });

  it('recentReleases：只收已公布、台北日期 5 天內；和 upcoming 不重疊', () => {
    const rel = (date: string, timeET: string): ScheduledRelease => ({ kind: 'cpi', date, timeET }) as ScheduledRelease;
    const sched = [rel('2026-11-26', '08:30'), rel('2026-11-28', '08:30'), rel('2026-12-02', '08:30'), rel('2026-12-02', '20:00'), rel('2026-12-04', '08:30')];
    const now = at('2026-12-03T08:00:00'); // 美東 12/02 19:00
    expect(recentReleases(now, 5, sched).map((r) => `${r.date} ${r.timeET}`)).toEqual(['2026-11-28 08:30', '2026-12-02 08:30']);
    expect(upcomingReleases(now, 14, sched).map((r) => `${r.date} ${r.timeET}`)).toEqual(['2026-12-02 20:00', '2026-12-04 08:30']);
    expect(Date.parse(releaseAt(sched[3]!))).toBeGreaterThan(now.getTime());
  });

  it('recentGeo／recentHolidays：已結束的才算過去，進行中的仍在接下來', () => {
    const g = (id: string, start: string, end?: string): GeoEvent => ({ id, type: 'summit', name: id, short: 'X', start, end, react: start });
    const evs = [g('old', '2026-11-20'), g('done', '2026-11-30', '2026-12-01'), g('ongoing', '2026-12-01', '2026-12-04')];
    const now = at('2026-12-03T08:00:00');
    expect(recentGeo(now, 5, evs).map((e) => e.id)).toEqual(['done']);
    expect(upcomingGeo(now, 14, evs).map((e) => e.id)).toEqual(['ongoing']);
    // 感恩節 11/26 不在 5 天內；美股 11/27 提早收盤在
    const thx = at('2026-11-30T09:00:00');
    const past = recentHolidays(thx, 5).map((h) => `${h.market} ${h.start} ${h.kind ?? ''}`);
    expect(past.some((x) => x.startsWith('us 2026-11-26'))).toBe(true);
    expect(upcomingHolidays(thx, 14).some((h) => h.start === '2026-11-26')).toBe(false);
  });

  it('EventsBar：預設收起，點開後列出、日期早的在最上面、灰字「N天前」', () => {
    render(<EventsBar regime={regime} outlooks={{}} now={at('2026-12-03T08:00:00')} onSelect={() => {}} />);
    const toggle = screen.getByRole('button', { name: /過去 5 天已公布（\d+ 筆）/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('.ev-past-list')).toBeNull();
    fireEvent.click(toggle);
    const list = document.querySelector('.ev-past-list')!;
    const cds = [...list.querySelectorAll('.ev-cd')].map((x) => x.textContent);
    expect(cds.length).toBeGreaterThan(0);
    expect(cds.every((c) => /^(今天|昨天|\d天前)$/.test(c ?? ''))).toBe(true);
    const ago = cds.map((c) => (c === '今天' ? 0 : c === '昨天' ? 1 : Number.parseInt(c ?? '', 10)));
    expect(ago).toEqual([...ago].sort((a, b) => b - a));
    expect(list.querySelector('.soon')).toBeNull();
    expect(list.textContent).toContain('已公布');
    expect(list.textContent).not.toContain('總分 ');
  });
});
