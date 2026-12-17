import { ColorType, CrosshairMode, LineSeries, LineStyle, createChart, type IChartApi, type MouseEventParams, type Time } from 'lightweight-charts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSeriesMap } from '../hooks/useData';
import { CHART_INTERACTION, attachTimeAxis, resetPriceScales, TIME_AXIS } from '../lib/chartInteraction';
import { END_LABEL_FONT, endLabelGapPx, rightGapBars } from '../lib/endLabels';
import { LineLabels, type LineLabel } from '../lib/lineLabels';
import { loadPref, savePref } from '../lib/storage';
import { cssVar } from '../lib/stressFormat';
import {
  analyzeRelStrength,
  earliestCommon,
  LOW_LOOKBACK_MONTHS,
  LOW_NEIGHBOR_DAYS,
  recentLowDate,
  requestedBase,
  RS_HERO,
  RS_IDS,
  RS_RANGES,
  RS_WINDOWS,
  type RsRange,
} from '../shared/relStrength';
import type { Bar } from '../shared/types';
import { PanelNote } from './PanelNote';

const RANGE_LABEL: Record<Exclude<RsRange, 'CUSTOM'>, string> = { '1M': '1個月', '3M': '3個月', '6M': '半年', YTD: '今年以來', '1Y': '1年' };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const fin = (v: number | null | undefined): v is number => v !== null && v !== undefined && Number.isFinite(v);
const p1 = (v: number | null | undefined) => (fin(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%` : '—');
const pp1 = (v: number | null | undefined) => (fin(v) ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}` : '—');
const sign = (v: number | null | undefined) => (!fin(v) ? '' : v > 0 ? 'up' : v < 0 ? 'down' : '');
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 進入可視範圍（含前後 600px）才載入資料 */
function useNearViewport(ref: { current: HTMLElement | null }): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: '600px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return near;
}

function loadCustom(): string | null {
  try {
    const v = window.localStorage.getItem('rs-base');
    return v && DATE_RE.test(v) ? v : null;
  } catch {
    return null;
  }
}

interface Props {
  version: string;
  themeKey: string;
}

export function RelStrengthPanel({ version, themeKey }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const endTextsRef = useRef<string[]>([]);
  const near = useNearViewport(sectionRef);
  const [range, setRange] = useState<RsRange>(() => loadPref<RsRange>('rs-range', RS_RANGES, '3M'));
  const [custom, setCustom] = useState<string | null>(loadCustom);
  const [resetKey, setResetKey] = useState(0);
  const [hoverTime, setHoverTime] = useState<string | null>(null);
  const [chartGen, setChartGen] = useState(0);

  const files = useSeriesMap(near ? RS_IDS : [], version);
  const ready = RS_IDS.every((id) => files[id]?.status === 'ready');
  const data = useMemo(() => {
    const out: Record<string, Bar[]> = {};
    if (ready) for (const id of RS_IDS) out[id] = (files[id] as { data: { data: Bar[] } }).data.data;
    return out;
  }, [ready, files]);
  const hero = data[RS_HERO.id];
  const lastDate = hero?.at(-1)?.[0] ?? null;
  const minDate = useMemo(() => (ready ? earliestCommon(data) : null), [ready, data]);
  const lowDate = useMemo(() => (hero ? recentLowDate(hero) : null), [hero]);
  const a = useMemo(
    () => (ready && lastDate ? analyzeRelStrength(data, requestedBase(range, lastDate, custom)) : null),
    [ready, data, lastDate, range, custom],
  );

  const pickRange = (r: RsRange) => {
    setRange(r);
    savePref('rs-range', r);
  };
  const pickCustom = (d: string) => {
    if (!DATE_RE.test(d)) return;
    setCustom(d);
    savePref('rs-base', d);
    pickRange('CUSTOM');
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !a) return;
    const grid = cssVar('--grid');
    const surface = cssVar('--surface');
    const textColor = cssVar('--text-3');
    const fontFamily = getComputedStyle(document.body).fontFamily;
    const chart = createChart(host, {
      autoSize: true,
      crosshair: { mode: CrosshairMode.Normal },
      localization: { locale: 'zh-TW', dateFormat: 'yyyy-MM-dd', priceFormatter: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(0)}%` },
      timeScale: { ...TIME_AXIS, rightOffset: 2, fixLeftEdge: true, fixRightEdge: false, minBarSpacing: 0.05, borderColor: grid },
      ...CHART_INTERACTION,
      layout: {
        ...CHART_INTERACTION.layout,
        background: { type: ColorType.Solid, color: surface },
        textColor: cssVar('--text-2'),
        fontSize: 11,
        fontFamily,
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { autoScale: true, borderColor: grid },
    });
    const fmt = { type: 'price' as const, precision: 1, minMove: 0.1 };
    const ends: LineLabel[] = [];
    let heroSeries: ReturnType<typeof chart.addSeries> | null = null;
    // 主角最後畫（疊在最上面）、線較粗
    for (const l of [...a.lines].sort((x, y) => Number(!!x.def.hero) - Number(!!y.def.hero))) {
      const color = cssVar(l.def.colorVar);
      const s = chart.addSeries(LineSeries, { color, lineWidth: l.def.hero ? 3 : 2, priceFormat: fmt, lastValueVisible: false, priceLineVisible: false });
      s.setData(l.points.map(([d, v]) => ({ time: d as Time, value: v })));
      if (l.def.hero) {
        heroSeries = s;
        // 0%＝起算日的水位
        s.createPriceLine({ price: 0, color: textColor, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
      }
      ends.push({ price: l.last, text: `${l.def.name} ${p1(l.last)}`, color, endTime: l.lastDate as Time });
    }
    endTextsRef.current = ends.map((e) => e.text);
    heroSeries?.attachPrimitive(
      new LineLabels(ends, { color: cssVar('--text-1'), background: surface, border: textColor, fontSize: END_LABEL_FONT, fontFamily, align: 'right', stack: true, stackAt: () => a.lastDate as Time }),
    );
    const handler = (param: MouseEventParams<Time>) => setHoverTime(typeof param.time === 'string' ? param.time : null);
    chart.subscribeCrosshairMove(handler);
    attachTimeAxis(chart);
    chartRef.current = chart;
    setChartGen((g) => g + 1);
    return () => {
      chart.unsubscribeCrosshairMove(handler);
      chart.remove();
      chartRef.current = null;
    };
  }, [a, themeKey]);

  // 一律顯示「起算日 → 最新」全段，右側留白放線尾標籤
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !a) return;
    const ts = chart.timeScale();
    const n = a.lines.find((l) => l.def.hero)?.points.length ?? 0;
    const apply = () => {
      resetPriceScales(chart);
      if (n < 2) {
        ts.fitContent();
        return;
      }
      const gapPx = endLabelGapPx(endTextsRef.current, getComputedStyle(document.body).fontFamily);
      const gap = rightGapBars(ts.width(), n - 1, gapPx);
      ts.applyOptions({ rightOffset: gap });
      ts.setVisibleLogicalRange({ from: 0, to: n - 1 + gap });
    };
    apply();
    const raf = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(raf);
  }, [chartGen, resetKey, a]);

  // 圖例：十字線所在日期各線的漲跌（沒有十字線時＝最新）
  const legend = useMemo(() => {
    if (!a) return null;
    const d = hoverTime ?? a.lastDate;
    const items = a.lines.map((l) => {
      let v: number | null = null;
      for (let i = l.points.length - 1; i >= 0; i--) {
        if (l.points[i]![0] <= d) {
          v = l.points[i]![1];
          break;
        }
      }
      return { def: l.def, v };
    });
    return { date: d, items };
  }, [a, hoverTime]);

  const failed = RS_IDS.flatMap((id) => (files[id]?.status === 'error' ? [`${id}：${(files[id] as { error: string }).error}`] : []));
  const heroRow = a?.rows.find((r) => r.def.hero);
  const best = a?.rows.filter((r) => !r.def.hero && fin(r.sinceBase)).at(0);
  const worst = a?.rows.filter((r) => !r.def.hero && fin(r.sinceBase)).at(-1);
  const rankText = (n: number | null | undefined) => (n ? `第 ${n}` : '—');

  return (
    <section ref={sectionRef} id="sec-rs" className="regime ms rs" aria-label="科技股相對強弱">
      <div className="regime-head">
        <div className="regime-title">
          <span className="label">科技股相對強弱（參考）</span>
        </div>
        {a && <span className="small muted num">美股 {a.lastDate}</span>}
      </div>

      {a && heroRow && (
        <>
          <p className="score num cr-verdict">
            <b>
              {RS_HERO.name} <span className={sign(heroRow.sinceBase)}>{p1(heroRow.sinceBase)}</span>
            </b>{' '}
            <span className="muted small">
              （自 {md(a.base)} 起，{a.heroRank.of} 條線中{rankText(a.heroRank.since)}）
            </span>
          </p>
          <p className="small num rs-line">
            {best && worst && (
              <>
                對照最強 {best.def.name} <span className={sign(best.sinceBase)}>{p1(best.sinceBase)}</span>（{RS_HERO.name}差距 <b>{pp1(best.heroGap)}</b>pp）、最弱 {worst.def.name}{' '}
                <span className={sign(worst.sinceBase)}>{p1(worst.sinceBase)}</span>（差距 <b>{pp1(worst.heroGap)}</b>pp）
              </>
            )}
          </p>
          <p className="small num rs-line muted" aria-label="換起算日的名次">
            換起算日，{RS_HERO.name}名次：
            {RS_WINDOWS.map((w, i) => (
              <span key={w.key}>
                {i > 0 && '｜'}
                {w.label} {rankText(a.heroRank.windows[w.key])}
              </span>
            ))}
          </p>
          {a.baseIsHeroLow && (
            <p className="small warn rs-line" role="note">
              ⚠️ 起算日 {md(a.base)} 是{RS_HERO.name}前後 {LOW_NEIGHBOR_DAYS} 個交易日的最低收盤（波段低點）：從低點起算，{RS_HERO.name}一定顯得最強。判斷強弱請看上一行固定起算日的名次。
            </p>
          )}
        </>
      )}

      <PanelNote>
        <div className="small muted ms-rule">
          <p>
            圖怎麼看：每條線都從起算日歸零，縱軸＝從那天起的累計漲跌。線在上面＝這段期間漲得多；兩條線的垂直距離＝差距（百分點）。粗藍線是{RS_HERO.name}，虛線是 0%（起算日水位）。
          </p>
          <p>
            起算日決定結論：同一組資料，從{RS_HERO.name}的低點起算它一定排第一，從高點起算一定墊底。所以面板固定列出 1 個月、3 個月、半年、1 年四個起算日的名次；四個都領先才算真的強，只有一個領先多半是起算日挑出來的。
          </p>
          <p>
            用途：看資金在 AI 族群裡往哪邊輪動（記憶體、晶圓代工、GPU、大型科技）。這是「已經發生的漲幅」，不是預測：領先的可以繼續領先，也可以均值回歸，本面板沒有回測、不計分、不是買賣訊號。
          </p>
          <p>
            資料：Yahoo Finance。{RS_HERO.name}、輝達、台積電 ADR、大七用除權息還原股價；那斯達克、費半是價格指數（不含股息，一年約少算 0.5～1 個百分點）。大七＝Roundhill Magnificent Seven ETF（MAGS，七檔等權重、2023-04 上市），不是市值加權。日期是美股交易日；台股開盤前看到的是美股前一晚收盤。
          </p>
        </div>
      </PanelNote>

      <div className="rs-controls">
        <div className="seg" role="group" aria-label="起算日">
          {(Object.keys(RANGE_LABEL) as Exclude<RsRange, 'CUSTOM'>[]).map((k) => (
            <button key={k} type="button" aria-pressed={range === k} onClick={() => pickRange(k)}>
              {RANGE_LABEL[k]}
            </button>
          ))}
          <button type="button" onClick={() => setResetKey((k) => k + 1)} aria-label="重設圖表縮放" title="重設縮放">
            ↺ 重設
          </button>
        </div>
        <label className={`rs-date small${range === 'CUSTOM' ? ' on' : ''}`}>
          自訂起算日
          <input
            type="date"
            aria-label="自訂起算日"
            value={range === 'CUSTOM' && a ? a.base : (custom ?? '')}
            min={minDate ?? undefined}
            max={lastDate ?? undefined}
            onChange={(e) => pickCustom(e.target.value)}
          />
        </label>
        {lowDate && (
          <button type="button" className="linkbtn small" onClick={() => pickCustom(lowDate)}>
            📍 從{RS_HERO.name}近 {LOW_LOOKBACK_MONTHS} 個月低點（{md(lowDate)}）起算
          </button>
        )}
      </div>

      {failed.length > 0 && <p className="small warn">載入失敗：{failed.join('；')}</p>}

      {!near || (!a && failed.length === 0) ? (
        <p className="cp-msg muted">載入中…</p>
      ) : !a ? (
        <p className="cp-msg warn">無法載入相對強弱資料</p>
      ) : (
        <>
          <div className="pricechart ms-chart">
            {legend && (
              <div className="legend num cm-legend rs-legend" aria-live="off">
                <span className="muted">
                  {legend.date}（自 {md(a.base)}）
                </span>
                {legend.items.map((it) => (
                  <span key={it.def.id} className="rs-key">
                    <i style={{ background: `var(${it.def.colorVar})` }} aria-hidden="true" />
                    {it.def.name} <b>{p1(it.v)}</b>
                  </span>
                ))}
              </div>
            )}
            <div ref={hostRef} className="chart-host rs-host" />
          </div>
          <div className="table-wrap">
            <table className="bt-table num rs-table">
              <caption className="small muted">
                各線漲跌（%）。「自起算日」跟著上面的起算日變；右邊四欄是固定起算日，用來檢查排名是不是起算日挑出來的。差距＝{RS_HERO.name}減該列（百分點）
              </caption>
              <thead>
                <tr>
                  <th>標的</th>
                  <th className="r">自 {md(a.base)}</th>
                  <th className="r">差距</th>
                  {RS_WINDOWS.map((w) => (
                    <th key={w.key} className="r">
                      {w.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.rows.map((r) => (
                  <tr key={r.def.id} className={r.def.hero ? 'hl' : ''}>
                    <td className="nw">
                      <i className="rs-dot" style={{ background: `var(${r.def.colorVar})` }} aria-hidden="true" />
                      {r.def.name}
                    </td>
                    <td className={`r ${sign(r.sinceBase)}`}>{p1(r.sinceBase)}</td>
                    <td className="r">{r.def.hero ? '—' : pp1(r.heroGap)}</td>
                    {RS_WINDOWS.map((w) => (
                      <td key={w.key} className={`r ${sign(r.windows[w.key])}`}>
                        {p1(r.windows[w.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
