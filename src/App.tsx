import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ChartPanel, type ChartPrefs } from './components/ChartPanel';
import { IndicatorTable } from './components/IndicatorTable';
import { BackToTop, JumpNav } from './components/JumpNav';
import { AiBubblePanel } from './components/AiBubblePanel';
import { BreadthPanel } from './components/BreadthPanel';
import { CrossMarketPanel } from './components/CrossMarketPanel';
import { EventsBar } from './components/EventsBar';
import { ForeignChipsPanel } from './components/ForeignChipsPanel';
import { JpValuationPanel } from './components/JpValuationPanel';
import { KrValuationPanel } from './components/KrValuationPanel';
import { MarginStressPanel } from './components/MarginStressPanel';
import { PolicyInflationPanel } from './components/PolicyInflationPanel';
import { RegimePanel } from './components/RegimePanel';
import { RelStrengthPanel } from './components/RelStrengthPanel';
import { SourceStatus } from './components/SourceStatus';
import { TwValuationPanel } from './components/TwValuationPanel';
import { UsRiskPanel } from './components/UsRiskPanel';
import { UsValuationPanel } from './components/UsValuationPanel';
import { ShippingPanel } from './components/ShippingPanel';
import { useBacktest, useCalendar, useBreadthStress, useForeignChips, useMarginStress, useScorecard, useSummary } from './hooks/useData';
import { buildRow } from './lib/rows';
import { loadList, loadPref, savePref } from './lib/storage';
import { formatTaipeiDateTime, todayInTaipei } from './shared/dates';
import { releasesByIndicator } from './shared/calendar';
import { INDICATOR_MAP } from './shared/indicators';
import { computeRegime } from './shared/regime';
import { outlooksFor } from './shared/outlook';
import { weekdayHoursBetween } from './lib/dataAge';
import { closureNote, MARKET_TEXT } from './shared/marketHolidays';
import { MA_PERIODS, type MaPeriod, type Period, type RangeKey } from './shared/timeseries';

const WIDE_QUERY = '(min-width: 1100px)';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

type UpDown = 'tw' | 'us';
type Theme = 'auto' | 'light' | 'dark';

export default function App() {
  const [reloadKey, setReloadKey] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const reload = () => {
    setReloadKey((k) => k + 1);
    setNowMs(Date.now());
  };
  const summaryState = useSummary(reloadKey);
  // 倒數與「下次公布」需要跟著時間走：每 5 分鐘更新一次現在時間
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 5 * 60_000);
    return () => window.clearInterval(t);
  }, []);
  const isWide = useMedia(WIDE_QUERY);
  const systemDark = useMedia(DARK_QUERY);

  const [upDown, setUpDown] = useState<UpDown>(() => loadPref('updown', ['tw', 'us'] as const, 'tw'));
  const [theme, setTheme] = useState<Theme>(() => loadPref('theme', ['auto', 'light', 'dark'] as const, 'auto'));
  const [prefs, setPrefs] = useState<ChartPrefs>(() => ({
    period: loadPref<Period>('period', ['D', 'W', 'M'], 'D'),
    range: loadPref<RangeKey>('range', ['3M', '6M', '1Y', '5Y', '10Y', 'ALL'], '1Y'),
    mas: loadList('mas', [20, 60, 240]).filter((p): p is MaPeriod => (MA_PERIODS as readonly number[]).includes(p)),
  }));
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.updown = upDown;
    savePref('updown', upDown);
  }, [upDown]);
  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    savePref('theme', theme);
  }, [theme]);

  const onPrefs = useCallback((p: ChartPrefs) => {
    setPrefs(p);
    savePref('period', p.period);
    savePref('range', p.range);
    savePref('mas', JSON.stringify(p.mas));
  }, []);

  const today = todayInTaipei(new Date(nowMs));
  const summary = summaryState.status === 'ready' ? summaryState.data : null;
  const backtest = useBacktest(summary?.generatedAt ?? null);
  const regime = useMemo(() => (summary ? computeRegime(summary, today) : null), [summary, today]);
  const rows = useMemo(() => (regime && summary ? regime.evals.map((ev) => buildRow(ev, summary)) : []), [regime, summary]);
  const calendar = useCalendar(summary?.generatedAt ?? null);
  const marginStress = useMarginStress(summary?.generatedAt ?? null);
  const breadthStress = useBreadthStress(summary?.generatedAt ?? null);
  const breadthStressOtc = useBreadthStress(summary?.generatedAt ?? null, 'breadth-stress-otc');
  const foreignChips = useForeignChips(summary?.generatedAt ?? null);
  const scorecard = useScorecard(summary?.generatedAt ?? null);
  const releases = useMemo(
    () => (summary ? releasesByIndicator(calendar, summary, new Date(nowMs)) : {}),
    [calendar, summary, nowMs],
  );

  const outlooks = useMemo(
    () => (regime ? outlooksFor(regime, new Date(nowMs), calendar) : {}),
    [regime, nowMs, calendar],
  );

  // 桌面版預設顯示加權指數圖表
  const activeId = selected ?? (isWide ? 'taiex' : null);
  const activeDef = activeId ? INDICATOR_MAP[activeId] : undefined;
  const activeEval = regime?.evals.find((e) => e.def.id === activeId);
  const overlay = !isWide && !!activeId;

  useEffect(() => {
    if (!overlay) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [overlay]);

  const themeKey = `${theme}-${systemDark}-${upDown}`;
  // 只計平日時數：排程週末不跑，週末沒更新不算異常
  const dataAgeHours = summary ? weekdayHoursBetween(Date.parse(summary.generatedAt), nowMs) : 0;
  // 公告休市：頁首提示「今天沒有新行情是正常的」（只在休市當下顯示）
  const closures = (['tw', 'us'] as const).map((m) => closureNote(m, new Date(nowMs))).filter((c) => c !== null);

  return (
    <div className="app">
      <div className="sticky-top">
      <header className="topbar">
        <div className="brand">
          <h1>美國總經 → 台股儀表板</h1>
          {import.meta.env.VITE_PREVIEW_LABEL && <span className="small warn">{import.meta.env.VITE_PREVIEW_LABEL}</span>}
          {summary && (
            <span className={`small num ${dataAgeHours > 24 ? 'warn' : 'muted'}`}>
              資料更新 {formatTaipeiDateTime(summary.generatedAt)}
              {dataAgeHours > 24 && '（平日超過 24 小時未更新）'}
            </span>
          )}
          {closures.map((c) => (
            <span key={c.market} className="small muted closure-note" title={`${c.date} ${c.name}：${MARKET_TEXT[c.market].name}沒有新資料是正常的`}>
              {MARKET_TEXT[c.market].flag} {MARKET_TEXT[c.market].name}
              {c.when === 'today' ? '今天' : '上個交易日'}休市（{c.name}）
            </span>
          ))}
        </div>
        <div className="tools">
          <button
            type="button"
            className="toolbtn"
            onClick={() => setUpDown(upDown === 'tw' ? 'us' : 'tw')}
            title="切換漲跌顏色慣例"
          >
            {upDown === 'tw' ? <><span className="up">紅漲</span><span className="down">綠跌</span></> : <><span className="up">綠漲</span><span className="down">紅跌</span></>}
          </button>
          <button
            type="button"
            className="toolbtn"
            onClick={() => setTheme(theme === 'auto' ? 'dark' : theme === 'dark' ? 'light' : 'auto')}
            title="切換主題"
          >
            {theme === 'auto' ? '自動' : theme === 'dark' ? '深色' : '淺色'}
          </button>
          <button type="button" className="toolbtn" onClick={reload} title="重新載入資料">
            ↻
          </button>
        </div>
      </header>
      {summary && regime && <JumpNav />}
      </div>

      {summaryState.status === 'loading' && <p className="pad muted">載入中…</p>}
      {summaryState.status === 'error' && (
        <div className="pad warn">
          無法載入資料（{summaryState.error}）。可能是資料尚未產生或網路問題。
          <button type="button" className="linkbtn" onClick={reload}>
            重試
          </button>
        </div>
      )}

      {summary && regime && (
        <main className={`layout${isWide ? ' wide' : ''}`}>
          <div className="col-main">
            <RegimePanel regime={regime} onSelect={setSelected} backtest={backtest} />
            <EventsBar
              regime={regime}
              outlooks={outlooks}
              now={new Date(nowMs)}
              onSelect={setSelected}
              scorecard={scorecard}
              icsPath={`${import.meta.env.BASE_URL}data/macro-events.ics`}
            />
            <IndicatorTable
              rows={rows}
              today={today}
              selectedId={activeId}
              onSelect={setSelected}
              releases={releases}
              outlooks={outlooks}
              nowScore={regime.score}
              now={new Date(nowMs)}
            />
            <CrossMarketPanel
              version={summary.generatedAt}
              themeKey={themeKey}
              mas={prefs.mas}
              onMas={(mas) => onPrefs({ ...prefs, mas })}
              calendar={calendar}
              summary={summary}
              now={new Date(nowMs)}
            />
            <RelStrengthPanel version={summary.generatedAt} themeKey={themeKey} />
            <PolicyInflationPanel version={summary.generatedAt} themeKey={themeKey} foreign={foreignChips} now={new Date(nowMs)} />
            <TwValuationPanel version={summary.generatedAt} themeKey={themeKey} />
            <UsValuationPanel version={summary.generatedAt} themeKey={themeKey} />
            <UsRiskPanel version={summary.generatedAt} themeKey={themeKey} />
            <AiBubblePanel version={summary.generatedAt} />
            <JpValuationPanel version={summary.generatedAt} themeKey={themeKey} />
            <KrValuationPanel version={summary.generatedAt} themeKey={themeKey} />
            <ForeignChipsPanel data={foreignChips} themeKey={themeKey} margin={marginStress} breadth={breadthStress} />
            <MarginStressPanel data={marginStress} themeKey={themeKey} />
            <BreadthPanel twse={breadthStress} otc={breadthStressOtc} themeKey={themeKey} />
            <ShippingPanel version={summary.generatedAt} themeKey={themeKey} />
            <SourceStatus summary={summary} />
          </div>
          {activeDef && activeEval && (
            <aside className={overlay ? 'overlay' : 'col-chart'}>
              <ChartPanel
                key={activeDef.id}
                def={activeDef}
                ev={activeEval}
                entry={summary.entries[activeDef.id]}
                version={summary.generatedAt}
                prefs={prefs}
                onPrefs={onPrefs}
                onClose={() => setSelected(isWide ? 'taiex' : null)}
                themeKey={themeKey}
                backtest={backtest?.indicators[activeDef.id]}
                backtestRange={backtest ? `${backtest.start}～${backtest.end}` : undefined}
              />
            </aside>
          )}
        </main>
      )}
      {summary && regime && !overlay && <BackToTop />}
    </div>
  );
}
