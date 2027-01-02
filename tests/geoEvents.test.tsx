// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { buildIcs } from '../scripts/fetch-data/writeIcs';
import { EventsBar } from '../src/components/EventsBar';
import { todayInTaipei } from '../src/shared/dates';
import {
  GEO_EVENTS,
  GEO_MAX_PER_YEAR,
  GEO_TYPE_TEXT,
  geoIcon,
  geoAtText,
  geoByReactionDay,
  geoCountdown,
  geoProblems,
  geoReactions,
  geoSpanText,
  geoWhenText,
  recentGeo,
  upcomingGeo,
  type GeoEvent,
} from '../src/shared/geoEvents';
import type { Regime } from '../src/shared/regime';

const ev = (o: Partial<GeoEvent> & Pick<GeoEvent, 'id' | 'start' | 'react'>): GeoEvent => ({ type: 'summit', name: o.id, short: 'X', ...o });
const at = (s: string) => new Date(`${s}+08:00`);

afterEach(cleanup);

describe('重大事件清單（config/geo-events.json）', () => {
  it('清單本身沒有問題：日期格式、id 不重複、react 不早於 start、每年不超過上限', () => {
    expect(geoProblems()).toEqual([]);
    expect(GEO_EVENTS.find((e) => e.id === 'apec-2026')).toMatchObject({ start: '2026-11-18', end: '2026-11-19', react: '2026-11-20', short: 'APEC+川習' });
    expect(GEO_EVENTS.filter((e) => e.type === 'bilateral').map((e) => `${e.start} ${e.name} ${e.react}`)).toEqual([
      '2017-04-06 川習會（海湖莊園） 2017-04-10',
      '2017-07-08 川習會（漢堡） 2017-07-10',
      '2017-11-08 川習會（北京） 2017-11-09',
      '2018-12-01 川習會（布宜諾斯艾利斯） 2018-12-03',
      '2019-06-29 川習會（大阪） 2019-07-01',
      '2025-10-30 川習會（釜山） 2025-10-30',
      '2026-05-14 川習會（北京） 2026-05-14',
      '2026-09-23 川習會（華盛頓） 2026-09-25',
    ]);
    expect(GEO_EVENTS.find((e) => e.id === 'g20-2026')).toMatchObject({ start: '2026-12-14', end: '2026-12-15' });
    expect(GEO_EVENTS.every((e, i) => i === 0 || e.start >= GEO_EVENTS[i - 1]!.start)).toBe(true);
  });

  it('檢查抓得到寫錯的資料與超過每年上限', () => {
    expect(geoProblems([ev({ id: 'a', start: '2026-01-05', end: '2026-01-03', react: '2026-01-05' })])).toEqual(['a：end 早於 start']);
    expect(geoProblems([ev({ id: 'a', start: '2026-01-05', react: '2026-01-02' })])[0]).toBe('a：react 早於 start');
    expect(geoProblems([ev({ id: 'a', start: '2026-01-05', react: '2026-01-20' })])).toEqual(['a：react 離結束日超過 5 天']);
    expect(geoProblems([ev({ id: 'a', start: '2026-01-05', react: '2026-01-05', short: '這段文字超過八個字' })])).toEqual(['a：short 超過 8 個字']);
    const many = Array.from({ length: GEO_MAX_PER_YEAR + 1 }, (_, i) => ev({ id: `e${i}`, start: `2026-03-${String(i + 1).padStart(2, '0')}`, react: `2026-03-${String(i + 1).padStart(2, '0')}` }));
    expect(geoProblems(many)).toEqual([`2026 年 ${GEO_MAX_PER_YEAR + 1} 筆，超過上限 ${GEO_MAX_PER_YEAR}`]);
    expect(geoProblems([many[0]!, many[0]!])).toContain('e0：id 重複');
  });

  it('事件列：還沒結束且在天數內的才列；倒數含「進行中」', () => {
    const list = [
      ev({ id: 'past', start: '2026-11-03', react: '2026-11-04' }),
      ev({ id: 'ongoing', start: '2026-11-18', end: '2026-11-19', react: '2026-11-20' }),
      ev({ id: 'soon', start: '2026-12-01', react: '2026-12-01' }),
      ev({ id: 'far', start: '2026-12-14', end: '2026-12-15', react: '2026-12-16' }),
    ];
    expect(upcomingGeo(at('2026-11-19T10:00:00'), 14, list).map((e) => e.id)).toEqual(['ongoing', 'soon']);
    expect(upcomingGeo(at('2026-11-20T00:30:00'), 14, list).map((e) => e.id)).toEqual(['soon']);
    expect(upcomingGeo(at('2026-11-20T00:30:00'), 60, list).map((e) => e.id)).toEqual(['soon', 'far']);
    expect(geoCountdown(list[1]!, at('2026-11-19T10:00:00'))).toBe('進行中');
    expect(geoCountdown(list[1]!, at('2026-11-18T08:00:00'))).toBe('今天');
    expect(geoCountdown(list[1]!, at('2026-11-17T08:00:00'))).toBe('明天');
    expect(geoCountdown(list[3]!, at('2026-11-20T00:30:00'))).toBe('24天後');
  });

  it('日期文字', () => {
    expect(geoWhenText(ev({ id: 'a', start: '2026-12-14', end: '2026-12-15', react: '2026-12-16' }))).toBe('12/14（一）～12/15（二）');
    expect(geoWhenText(ev({ id: 'a', start: '2026-11-03', react: '2026-11-04' }))).toBe('11/03（二）');
    expect(geoSpanText(ev({ id: 'a', start: '2026-11-18', end: '2026-11-19', react: '2026-11-20' }))).toBe('11/18–19');
    expect(geoSpanText(ev({ id: 'a', start: '2026-12-30', end: '2027-01-02', react: '2027-01-04' }))).toBe('12/30–1/2');
    expect(geoSpanText(ev({ id: 'a', start: '2026-11-03', react: '2026-11-04' }))).toBe('11/3');
  });

  it('K 棒標記：react 當天或之後第一個交易日；還沒到、早於資料起點的不標；同日合併', () => {
    const tw = ['2026-11-04', '2026-11-05', '2026-11-09', '2026-11-10', '2026-11-19'];
    const list = [
      ev({ id: 'old', start: '2026-05-14', react: '2026-05-14' }),
      ev({ id: 'mid', start: '2026-11-03', react: '2026-11-04' }),
      ev({ id: 'weekend', start: '2026-11-07', react: '2026-11-07' }),
      ev({ id: 'same', start: '2026-11-09', react: '2026-11-09' }),
      ev({ id: 'apec', start: '2026-11-18', end: '2026-11-19', react: '2026-11-20' }),
    ];
    const m = geoByReactionDay(tw, list);
    expect([...m.keys()]).toEqual(['2026-11-04', '2026-11-09']);
    expect(m.get('2026-11-09')!.map((e) => e.id)).toEqual(['weekend', 'same']);
    expect(geoByReactionDay([...tw, '2026-11-20'], list).get('2026-11-20')!.map((e) => e.id)).toEqual(['apec']);
    expect(geoByReactionDay([], list).size).toBe(0);
  });
});

describe('戰爭轉折日', () => {
  it('俄烏（開戰、雙普會、局部停火、阿布達比和談）＋美軍直接出兵（阿富汗、伊拉克、空襲伊朗核設施、委內瑞拉、美伊戰爭、古巴、2027 再襲伊朗與油輪禁令）', () => {
    expect(GEO_EVENTS.filter((e) => e.type === 'war').map((e) => `${e.start} ${e.short} ${e.react}`)).toEqual([
      '2001-10-07 阿富汗開戰 2001-10-08',
      '2003-03-20 伊拉克開戰 2003-03-20',
      '2022-02-24 俄烏開戰 2022-02-24',
      '2025-06-22 空襲核設施 2025-06-23',
      '2025-08-15 雙普會 2025-08-18',
      '2026-01-03 委內瑞拉 2026-01-05',
      '2026-02-28 美伊開戰 2026-03-02',
      '2026-04-07 美伊停火 2026-04-08',
      '2026-06-14 美伊備忘錄 2026-06-15',
      '2026-07-08 停火破局 2026-07-09',
      '2026-10-27 俄烏停火 2026-10-27',
      '2026-11-10 俄烏和談 2026-11-12',
      '2026-12-28 空襲古巴 2026-12-29',
      '2027-01-01 再襲伊朗 2027-01-04',
      '2027-01-02 油輪禁令 2027-01-04',
    ]);
  });

  it('戰爭另計上限（每年 8 筆），不佔政經事件的 10 筆', () => {
    const war = (id: string, d: string) => ev({ id, type: 'war', start: d, react: d });
    const ten = Array.from({ length: GEO_MAX_PER_YEAR }, (_, i) => ev({ id: `e${i}`, start: `2026-03-${String(i + 1).padStart(2, '0')}`, react: `2026-03-${String(i + 1).padStart(2, '0')}` }));
    const eight = [1, 2, 3, 4, 5, 6, 7, 8].map((m) => war(`w${m}`, `2026-0${m}-01`));
    expect(geoProblems([...ten, ...eight])).toEqual([]);
    expect(geoProblems([...eight, war('w9', '2026-09-01')])).toEqual(['2026 年戰爭 9 筆，超過上限 8']);
    expect(geoProblems()).toEqual([]);
  });
});

describe('突發事件', () => {
  it('回補 10 筆＋2026 黃仁勳辭任、復職；另計上限（每年 3 筆）', () => {
    expect(GEO_EVENTS.filter((e) => e.type === 'shock').map((e) => `${e.start} ${e.short} ${e.react}`)).toEqual([
      '1999-09-21 921地震 1999-09-27',
      '2001-09-11 九一一 2001-09-13',
      '2003-04-24 SARS封院 2003-04-25',
      '2004-03-19 319槍擊 2004-03-22',
      '2008-09-15 雷曼 2008-09-15',
      '2011-03-11 日本311 2011-03-14',
      '2011-08-05 美債降評 2011-08-08',
      '2016-06-23 英國脫歐 2016-06-24',
      '2020-03-11 COVID大流行 2020-03-12',
      '2024-08-05 0805股災 2024-08-05',
      '2026-11-12 黃仁勳辭任 2026-11-13',
      '2026-11-23 黃仁勳復職 2026-11-24',
    ]);
    const sh = (id: string, d: string) => ev({ id, type: 'shock', start: d, react: d });
    const three = [1, 2, 3].map((m) => sh(`s${m}`, `2026-0${m}-01`));
    expect(geoProblems(three)).toEqual([]);
    expect(geoProblems([...three, sh('s4', '2026-04-01')])).toEqual(['2026 年突發 4 筆，超過上限 3']);
    expect(geoProblems()).toEqual([]);
  });
});

describe('聽證會', () => {
  it('Fed 主席（2026-04 華許提名、2026-07 首次作證）＋2026-12 黃仁勳、盧特尼克；另計上限 6', () => {
    expect(GEO_EVENTS.filter((e) => e.type === 'hearing').map((e) => `${e.start} ${e.short} ${e.react}`)).toEqual([
      '2026-04-21 華許提名 2026-04-22',
      '2026-07-14 華許作證 2026-07-15',
      '2026-12-03 黃聽證 2026-12-04',
      '2026-12-10 黃閉門 2026-12-11',
      '2026-12-17 盧聽證 2026-12-18',
    ]);
    // 公開場有開始時刻（美東 10:00＝台北 23:00）；閉門場與時間未公布的列全天
    expect(geoAtText(GEO_EVENTS.find((e) => e.id === 'nvda-huang-senate-2026')!)).toBe('台北 12/03（四）23:00');
    expect(GEO_EVENTS.find((e) => e.id === 'nvda-huang-hpsci-2026')!.at).toBeUndefined();
    expect(geoProblems()).toEqual([]);
  });

  it('Fed 主席半年度作證：眾院、參院連兩天併一筆；美東 10:00（夏令）＝台北 22:00，台股隔天反應', () => {
    const mpr = GEO_EVENTS.find((e) => e.id === 'fed-warsh-mpr-2026-07')!;
    expect([mpr.start, mpr.end, mpr.react]).toEqual(['2026-07-14', '2026-07-15', '2026-07-15']);
    expect(geoAtText(mpr)).toBe('台北 07/14（二）22:00');
    expect(geoAtText(GEO_EVENTS.find((e) => e.id === 'fed-warsh-confirm-2026')!)).toBe('台北 04/21（二）22:00');
  });

  it('聽證會另計：不擠掉峰會、選舉；第 7 筆才報錯', () => {
    const hr = (id: string, d: string) => ev({ id, type: 'hearing', start: d, react: d });
    const six = [1, 2, 3, 4, 5, 6].map((m) => hr(`h${m}`, `2026-0${m}-01`));
    expect(geoProblems(six)).toEqual([]);
    expect(geoProblems([...six, hr('h7', '2026-07-01')])).toEqual(['2026 年聽證會 7 筆，超過上限 6']);
  });

  it('事件列與行事曆：🏛️、標「聽證會」；閉門場是全天事件、不設提醒', () => {
    const now = at('2026-12-05T09:00:00');
    expect(upcomingGeo(now, 14).map((e) => e.id)).toEqual(['nvda-huang-hpsci-2026', 'g20-2026', 'lutnick-senate-2026']);
    const ics = buildIcs({ summary: null, calendar: null, now });
    const vevent = ics.split('BEGIN:VEVENT').find((b) => b.includes('UID:geo-nvda-huang-hpsci-2026@'))!;
    expect(vevent).toContain('SUMMARY:🏛️ 黃仁勳眾院機密聽證（情報委員會）');
    expect(vevent).toContain('DTSTART;VALUE=DATE:20261210');
    expect(vevent).not.toContain('VALARM');
    expect(vevent).toContain('重大事件（聽證會）');
  });
});

describe('訴訟', () => {
  it('Meta：2025 FTC 一審＋2026 四筆判決／和解＋2027-02 學區指標審判；⚖️、標「訴訟」；春節休市 → 台股 2/11 反應', () => {
    expect(GEO_EVENTS.filter((e) => e.type === 'court').map((e) => `${e.start} ${e.short} ${e.react}`)).toEqual([
      '2025-11-18 Meta反壟斷 2025-11-19',
      '2026-03-24 Meta新州案 2026-03-25',
      '2026-03-25 Meta成癮案 2026-03-26',
      '2026-08-26 Meta和解 2026-08-27',
      '2026-10-21 Meta罰款 2026-10-22',
      '2027-02-08 Meta學區案 2027-02-11',
    ]);
    const e = GEO_EVENTS.find((x) => x.id === 'meta-tucson-bellwether-2027')!;
    expect(geoIcon(e)).toBe('⚖️');
    expect(GEO_TYPE_TEXT[e.type]).toBe('訴訟');
    expect(e.at).toBeUndefined();
    expect(geoProblems()).toEqual([]);
  });

  it('訴訟另計：第 5 筆才報錯', () => {
    const ct = (id: string, d: string) => ev({ id, type: 'court', start: d, react: d });
    const four = [1, 2, 3, 4].map((m) => ct(`c${m}`, `2027-0${m}-01`));
    expect(geoProblems(four)).toEqual([]);
    expect(geoProblems([...four, ct('c5', '2027-05-01')])).toEqual(['2027 年訴訟 5 筆，超過上限 4']);
  });
});

describe('升降息', () => {
  it('2026-09 首度升息、2026-12 再升息：🏦、標「升降息」、台股隔天反應', () => {
    expect(GEO_EVENTS.filter((e) => e.type === 'fed').map((e) => `${e.start} ${e.short} ${e.react}`)).toEqual([
      '2026-09-16 首度升息 2026-09-17',
      '2026-12-09 再升息 2026-12-10',
    ]);
    const e = GEO_EVENTS.find((x) => x.id === 'fomc-hike-2026-12')!;
    expect(geoIcon(e)).toBe('🏦');
    expect(GEO_TYPE_TEXT[e.type]).toBe('升降息');
    expect(geoAtText(e)).toBe('台北 12/10（四）03:00');
    expect(geoProblems()).toEqual([]);
  });

  it('只標在 K 棒上：事件列（接下來／過去 5 天）與行事曆都不列，避免和 FOMC 利率決議重複', () => {
    const now = at('2026-12-11T09:00:00');
    expect(recentGeo(now, 5).some((g) => g.type === 'fed')).toBe(false);
    expect(upcomingGeo(at('2026-12-08T09:00:00'), 14).some((g) => g.type === 'fed')).toBe(false);
    expect(geoByReactionDay(['2026-09-17', '2026-12-09', '2026-12-10']).get('2026-12-10')?.some((g) => g.type === 'fed')).toBe(true);
    const ics = buildIcs({ summary: null, calendar: null, now, schedule: [] }).replace(/\r\n /g, '');
    expect(ics).not.toContain('fomc-hike-2026-12');
  });
});

describe('晶片法規', () => {
  it('2022 晶片法案、2022 對中管制、2026 出口管制現代化法案：📜、標「晶片法規」；連假後第一個交易日反應', () => {
    expect(GEO_EVENTS.filter((e) => e.type === 'law').map((e) => `${e.start} ${e.short} ${e.react}`)).toEqual([
      '2022-08-09 晶片法案 2022-08-10',
      '2022-10-07 晶片管制 2022-10-11',
      '2026-12-21 晶片法案 2026-12-22',
    ]);
    const e = GEO_EVENTS.find((x) => x.id === 'ecma-2026')!;
    expect(geoIcon(e)).toBe('📜');
    expect(GEO_TYPE_TEXT[e.type]).toBe('晶片法規');
    expect(recentGeo(at('2026-12-23T19:00:00'), 5).some((g) => g.id === 'ecma-2026')).toBe(true);
    expect(geoProblems()).toEqual([]);
  });

  it('晶片法規另計：第 5 筆才報錯', () => {
    const lw = (id: string, d: string) => ev({ id, type: 'law', start: d, react: d });
    const four = [1, 2, 3, 4].map((m) => lw(`l${m}`, `2027-0${m}-01`));
    expect(geoProblems(four)).toEqual([]);
    expect(geoProblems([...four, lw('l5', '2027-05-01')])).toEqual(['2027 年晶片法規 5 筆，超過上限 4']);
  });
});

describe('關稅轉折日', () => {
  it('2018–2019 第一次貿易戰＋2025：利空利多都放', () => {
    expect(GEO_EVENTS.filter((e) => e.type === 'tariff').map((e) => `${e.start} ${e.short} ${e.react}`)).toEqual([
      '2018-03-22 301 2018-03-23',
      '2018-07-06 開徵 2018-07-06',
      '2019-05-05 加碼25% 2019-05-06',
      '2019-08-01 3000億 2019-08-02',
      '2019-12-13 第一階段 2019-12-13',
      '2025-04-02 對等關稅 2025-04-07',
      '2025-04-09 暫緩90天 2025-04-10',
      '2025-05-12 日內瓦休兵 2025-05-13',
      '2025-07-31 台灣20% 2025-08-01',
    ]);
  });
});

describe('科技大會：NVIDIA GTC 主題演講', () => {
  it('2023–2027 五場；台北開講時間與台股反應日', () => {
    const gtc = GEO_EVENTS.filter((e) => e.id.startsWith('gtc-'));
    expect(gtc.map((e) => `${e.start} ${e.short} ${e.react} ${geoAtText(e)}`)).toEqual([
      '2023-03-21 GTC 2023-03-22 台北 03/21（二）23:00',
      '2024-03-18 GTC 2024-03-19 台北 03/19（二）04:00',
      '2025-03-18 GTC 2025-03-19 台北 03/19（三）01:00',
      '2026-03-16 GTC 2026-03-17 台北 03/17（二）02:00',
      '2027-03-15 GTC 2027-03-16 台北 03/16（二）02:00（預估）',
    ]);
    // 只有 2027 是推估
    expect(gtc.filter((e) => e.tentative).map((e) => e.id)).toEqual(['gtc-2027']);
    // 區域場只放 2026 GTC DC（黃仁勳未主講）
    const dc = GEO_EVENTS.find((e) => e.id === 'dc-gtc-2026')!;
    expect(`${dc.start} ${dc.short} ${dc.react} ${geoAtText(dc)}`).toBe('2026-12-01 GTC DC 2026-12-02 台北 12/02（三）03:00');
  });

  it('CES（2025 起，黃仁勳有演講的年份）與 COMPUTEX：台北開講時間與台股反應日', () => {
    const txt = (pre: string) => GEO_EVENTS.filter((e) => e.id.startsWith(pre)).map((e) => `${e.start} ${e.react} ${geoAtText(e) ?? '無時刻'}`);
    expect(txt('ces-')).toEqual([
      '2025-01-06 2025-01-07 台北 01/07（二）10:30',
      '2026-01-05 2026-01-06 台北 01/06（二）05:00',
      '2027-01-06 2027-01-07 無時刻',
    ]);
    expect(txt('computex-')).toEqual([
      '2023-05-29 2023-05-29 台北 05/29（一）11:00',
      '2024-06-02 2024-06-03 台北 06/02（日）19:00',
      '2025-05-19 2025-05-19 台北 05/19（一）11:00',
      '2026-06-01 2026-06-01 台北 06/01（一）11:00',
      '2027-05-31 2027-05-31 台北 05/31（一）11:00（預估）',
    ]);
    expect(GEO_EVENTS.filter((e) => e.tentative).map((e) => e.id)).toEqual(['nvda-2027-02', 'gtc-2027', 'computex-2027', 'tpca-2027']);
  });

  it('TPCA 台灣電路板展：展期全天、開展日即反應日；2027 日期待確認', () => {
    const t = GEO_EVENTS.filter((e) => e.id.startsWith('tpca-'));
    expect(t.map((e) => `${e.start}~${e.end} ${e.react} ${e.short}`)).toEqual([
      '2023-10-25~2023-10-27 2023-10-25 PCB展',
      '2024-10-23~2024-10-25 2024-10-23 PCB展',
      '2025-10-22~2025-10-24 2025-10-22 PCB展',
      '2026-10-20~2026-10-22 2026-10-20 PCB展',
      '2027-10-19~2027-10-21 2027-10-19 PCB展',
    ]);
    expect(t.every((e) => !e.at)).toBe(true);
    render(<EventsBar regime={{ score: 0, signal: 'neutral', items: [] } as unknown as Regime} outlooks={{}} now={at('2027-10-12T09:00:00')} onSelect={() => {}} />);
    const row = screen.getByText(/TPCA Show/).closest('button')!;
    expect(row.textContent).toContain('（待確認）');
    const ics = buildIcs({ summary: null, calendar: null, now: at('2027-10-01T09:00:00') });
    const b = ics.split('BEGIN:VEVENT').find((x) => x.includes('UID:geo-tpca-2027@'))!;
    expect(b).toContain('DTSTART;VALUE=DATE:20271019');
    expect(b.replace(/\r?\n /g, '')).toContain('日期待確認');
  });

  it('SEMICON Taiwan 開展日反應；OCP 在美國，台股隔天反應；2027 皆已公告', () => {
    const txt = (pre: string) => GEO_EVENTS.filter((e) => e.id.startsWith(pre)).map((e) => `${e.start}~${e.end} ${e.react}${e.tentative ? ' ?' : ''}`);
    expect(txt('semicon-')).toEqual([
      '2023-09-06~2023-09-08 2023-09-06',
      '2024-09-04~2024-09-06 2024-09-04',
      '2025-09-10~2025-09-12 2025-09-10',
      '2026-09-02~2026-09-04 2026-09-02',
      '2027-08-18~2027-08-20 2027-08-18',
    ]);
    expect(txt('ocp-')).toEqual([
      '2023-10-17~2023-10-19 2023-10-18',
      '2024-10-15~2024-10-17 2024-10-16',
      '2025-10-13~2025-10-16 2025-10-14',
      '2026-10-12~2026-10-15 2026-10-13',
      '2027-10-04~2027-10-07 2027-10-05',
    ]);
  });

  it('NVIDIA 財報：每季一筆、13:20 PT 公布＝台北清晨、台股隔天反應；行事曆不設提醒', () => {
    const n = GEO_EVENTS.filter((e) => e.type === 'earnings');
    expect(n).toHaveLength(17);
    expect(n.every((e) => e.id.startsWith('nvda-') && e.at)).toBe(true);
    expect(geoAtText(n.find((e) => e.id === 'nvda-2026-11')!)).toBe('台北 11/18（三）05:20');
    expect(geoAtText(n.find((e) => e.id === 'nvda-2026-08')!)).toBe('台北 08/27（四）04:20');
    expect(geoAtText(n.find((e) => e.id === 'nvda-2027-02')!)).toBe('台北 02/25（四）05:20（預估）');
    for (const e of n) expect(todayInTaipei(new Date(e.at!))).toBe(e.react);
    const ics = buildIcs({ summary: null, calendar: null, now: at('2027-02-10T09:00:00') });
    const b = ics.split('BEGIN:VEVENT').find((x) => x.includes('UID:geo-nvda-2027-02@'))!;
    expect(b).toContain('DTSTART:20270224T212000Z');
    expect(b).not.toContain('VALARM');
    expect(b).toContain('📊');
    render(<EventsBar regime={{ score: 0, signal: 'neutral', items: [] } as unknown as Regime} outlooks={{}} now={at('2027-02-20T09:00:00')} onSelect={() => {}} />);
    expect(screen.getByText(/NVIDIA 財報（FY27 Q4）/).closest('button')!.textContent).toContain('📊');
  });

  it('財報每年上限 4 筆另計', () => {
    const er = (id: string, d: string) => ev({ id, type: 'earnings', start: d, react: d });
    const four = [2, 5, 8, 11].map((m) => er(`n${m}`, `2026-${String(m).padStart(2, '0')}-20`));
    expect(geoProblems(four)).toEqual([]);
    expect(geoProblems([...four, er('n12', '2026-12-20')])).toEqual(['2026 年財報 5 筆，超過上限 4']);
  });

  it('科技大會另計上限（每年 7 筆），不佔政經事件的 10 筆', () => {
    const tech = (id: string, d: string) => ev({ id, type: 'tech', start: d, react: d });
    const ten = Array.from({ length: GEO_MAX_PER_YEAR }, (_, i) => ev({ id: `e${i}`, start: `2026-03-${String(i + 1).padStart(2, '0')}`, react: `2026-03-${String(i + 1).padStart(2, '0')}` }));
    const six = [1, 2, 3, 4, 5, 6, 7].map((m) => tech(`t${m}`, `2026-0${m + 2}-01`));
    expect(geoProblems([...ten, ...six])).toEqual([]);
    expect(geoProblems([...six, tech('t8', '2026-11-01')])).toEqual(['2026 年科技大會 8 筆，超過上限 7']);
  });

  it('at 沒有時區、或台北開講日晚於 react 會被檢查出來', () => {
    expect(geoProblems([ev({ id: 'a', start: '2027-03-15', react: '2027-03-16', at: '2027-03-15T11:00:00' })])).toEqual(['a：at 要含時區']);
    expect(geoProblems([ev({ id: 'a', start: '2027-03-15', react: '2027-03-15', at: '2027-03-15T11:00:00-07:00' })])).toEqual(['a：react 早於台北開始時間']);
  });

  it('事件列：🎤、台北時間、以台北日期倒數；美西當天結束後、台北開講前仍列出', () => {
    const g = GEO_EVENTS.find((e) => e.id === 'gtc-2027')!;
    expect(geoCountdown(g, at('2027-03-15T09:00:00'))).toBe('明天');
    expect(geoCountdown(g, at('2027-03-16T00:30:00'))).toBe('今天');
    expect(upcomingGeo(at('2027-03-16T00:30:00'), 14).map((e) => e.id)).toContain('gtc-2027');
    expect(upcomingGeo(at('2027-03-17T09:00:00'), 14).map((e) => e.id)).not.toContain('gtc-2027');
    render(<EventsBar regime={{ score: 0, signal: 'neutral', items: [] } as unknown as Regime} outlooks={{}} now={at('2027-03-10T09:00:00')} onSelect={() => {}} />);
    const row = screen.getByText(/GTC 主題演講/).closest('button')!;
    expect(row.textContent).toContain('🎤');
    expect(row.textContent).toContain('台北 03/16（二）02:00（預估）');
    expect(row.textContent).toContain('6天後');
  });

  it('行事曆：定時事件 2 小時、30 分鐘前提醒，推估的標「時間預估」', () => {
    const ics = buildIcs({ summary: null, calendar: null, now: at('2027-03-01T09:00:00') });
    const b = ics.split('BEGIN:VEVENT').find((x) => x.includes('UID:geo-gtc-2027@'))!;
    expect(b).toContain('DTSTART:20270315T180000Z');
    expect(b).toContain('DURATION:PT2H');
    expect(b).toContain('TRIGGER:-PT30M');
    expect(b.replace(/\r?\n /g, '')).toContain('時間預估');
    expect(b).not.toContain('VALUE=DATE');
  });
});

describe('重大事件一覽：台股反應', () => {
  it('當日對前一日、之後 5／20 日從反應日收盤起算；資料不夠或還沒發生＝null', () => {
    // 30 根：收盤 100、101、…、129；日期用連續平日近似
    const bars = Array.from({ length: 30 }, (_, i) => [`2026-01-${String(i + 1).padStart(2, '0')}`, 0, 0, 0, 100 + i] as const);
    const list = [
      ev({ id: 'first', start: '2026-01-01', react: '2026-01-01' }),
      ev({ id: 'mid', start: '2026-01-03', react: '2026-01-03' }),
      ev({ id: 'late', start: '2026-01-27', react: '2026-01-27' }),
      ev({ id: 'future', start: '2026-02-10', react: '2026-02-10' }),
    ];
    const r = geoReactions(bars, list);
    expect(r[0]).toMatchObject({ day: '2026-01-01', dayPct: null });
    expect(r[1]!.day).toBe('2026-01-03');
    expect(r[1]!.dayPct).toBeCloseTo((102 / 101 - 1) * 100, 6);
    expect(r[1]!.after5).toBeCloseTo((107 / 102 - 1) * 100, 6);
    expect(r[1]!.after20).toBeCloseTo((122 / 102 - 1) * 100, 6);
    expect(r[2]).toMatchObject({ day: '2026-01-27', after5: null, after20: null });
    expect(r[2]!.dayPct).not.toBeNull();
    expect(r[3]).toEqual({ event: list[3], day: null, dayPct: null, after5: null, after20: null });
  });
});

describe('重大事件：事件列與行事曆', () => {
  const regime = { score: 0, signal: 'neutral', items: [] } as unknown as Regime;

  it('事件列：和公布日程依時間混排，標 🌐、不計分', () => {
    const now = at('2026-12-10T09:00:00');
    const { container } = render(<EventsBar regime={regime} outlooks={{}} now={now} onSelect={() => {}} />);
    const row = screen.getByText(/G20 領袖峰會/).closest('button')!;
    expect(row.textContent).toContain('🌐');
    expect(row.textContent).toContain('4天後');
    expect(row.textContent).toContain('12/14（一）～12/15（二）');
    expect(row.textContent).toContain('不計分');
    // 依時間排序：12/10 CPI（台北 21:30）在 G20（12/14）之前
    const names = [...container.querySelectorAll('.ev-name')].map((n) => n.textContent ?? '');
    expect(names.findIndex((n) => n.includes('CPI'))).toBeLessThan(names.findIndex((n) => n.includes('G20')));
  });

  it('APEC 結束後不再出現在事件列', () => {
    render(<EventsBar regime={regime} outlooks={{}} now={at('2026-11-20T00:30:00')} onSelect={() => {}} />);
    expect(screen.queryByText(/APEC/)).toBeNull();
  });

  it('行事曆：全天事件、不設提醒；結束超過 14 天的不列', () => {
    const ics = buildIcs({ summary: null, calendar: null, now: at('2026-11-20T00:30:00') });
    const block = (uid: string) => ics.split('BEGIN:VEVENT').find((b) => b.includes(`UID:${uid}@`));
    const g20 = block('geo-g20-2026')!;
    expect(g20).toContain('DTSTART;VALUE=DATE:20261214');
    expect(g20).toContain('DTEND;VALUE=DATE:20261216');
    expect(g20).toContain('G20');
    expect(g20).not.toContain('VALARM');
    expect(block('geo-apec-2026')).toBeDefined();
    expect(block('geo-us-cn-truce-2027-01')).toContain('DTSTART;VALUE=DATE:20270110');
    expect(block('geo-trump-xi-beijing-2026')).toBeUndefined();
    expect(ics).toContain('X-WR-CALNAME:總經公布（美國・台灣）＋重大事件');
  });
});
