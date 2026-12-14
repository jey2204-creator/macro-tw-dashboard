import { useEffect, useMemo, useRef, useState } from 'react';
import { useSeriesMap } from '../hooks/useData';
import {
  AI_CAPEX,
  analyzeAiBubble,
  BREADTH_DROP,
  CAPE_RED,
  CAPE_WARN,
  FED_RED,
  HY_RED,
  HY_WIDEN_RED,
  HY_WIN_RED,
  HY_WIDEN_WARN,
  LAMP_COLOR,
  LAMP_TEXT,
  TEN_JUMP_RED,
  TEN_JUMP_WARN,
  TEN_RED,
  TEN_WARN,
  type CapexFile,
  type CheckRow,
} from '../shared/aiBubble';
import type { Point } from '../shared/timeseries';
import { PanelNote } from './PanelNote';

const IDS = ['fed', 'fed_target_legacy', 'us10y', 'hy_oas', 'spx_cape', 'rsp', 'spy'] as const;
const CHANGE_TEXT = { up: '⬆️ 上修', hold: '➡️ 維持', down: '⬇️ 下修' } as const;
const REASON_TEXT = { supply: '供給延遲', demand: '需求轉弱' } as const;
const md = (d: string | null) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '—');

function Lamp({ color }: { color: string }) {
  return <i className="lamp" style={{ background: `var(${color})` }} aria-hidden="true" />;
}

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

function RowCard({ r, capex }: { r: CheckRow; capex: CapexFile }) {
  return (
    <li className="ab-row">
      <div className="ab-head">
        {r.lamp ? <Lamp color={LAMP_COLOR[r.lamp]} /> : <i className="lamp" aria-hidden="true" />}
        <b>
          {r.icon} {r.label}
        </b>
        <span className="small muted">{r.lamp ? LAMP_TEXT[r.lamp] : '—'}</span>
      </div>
      <div className="small num ab-line">
        <span className="muted">現在{r.asOf ? `（${md(r.asOf)}）` : ''}：</span>
        {r.now}
      </div>
      <div className="small num ab-line">
        <span className="muted">2000-03：</span>
        {r.then}
      </div>
      <div className="small ab-why">→ {r.why}</div>
      {r.key === 'capex' && (
        <details className="ab-capex">
          <summary className="small">四家明細（下次更新：{capex.nextUpdate}）</summary>
          <ul className="small">
            {capex.companies.map((c) => (
              <li key={c.name}>
                <b>{c.name}</b> {c.guide}｜{CHANGE_TEXT[c.change]}
                {c.reason && `（${REASON_TEXT[c.reason]}）`}
                <div className="muted">
                  {c.detail}{' '}
                  <a href={c.source} target="_blank" rel="noreferrer">
                    來源
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

interface Props {
  version: string;
  /** 測試用：取代 config/ai-capex.json */
  capex?: CapexFile;
}

/** AI 泡沫觸發檢查表：五個條件對照 2000 年網路泡沫；參考、不計分 */
export function AiBubblePanel({ version, capex = AI_CAPEX }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const near = useNearViewport(sectionRef);
  const files = useSeriesMap(near ? IDS : [], version);
  const failed = IDS.flatMap((id) => (files[id]?.status === 'error' ? [id] : []));
  const loaded = IDS.every((id) => files[id]?.status === 'ready' || files[id]?.status === 'error') && near;
  const result = useMemo(() => {
    if (!loaded) return null;
    const pts = (id: string): Point[] => (files[id]?.status === 'ready' ? files[id]!.data.data.map((b) => [b[0], b[4]] as Point) : []);
    return analyzeAiBubble({
      fed: pts('fed'),
      fedLegacy: pts('fed_target_legacy'),
      us10y: pts('us10y'),
      hyOas: pts('hy_oas'),
      cape: pts('spx_cape'),
      rsp: pts('rsp'),
      spy: pts('spy'),
      capex,
    });
  }, [loaded, files, capex]);

  const stageColor = !result
    ? '--text-3'
    : result.stage.burst || result.stage.score >= 6
      ? '--lamp-red'
      : result.stage.score >= 3
        ? '--lamp-yellowred'
        : '--lamp-green';

  return (
    <section ref={sectionRef} id="sec-ai" className="regime ms ab" aria-label="AI 泡沫觸發檢查表">
      <div className="regime-head">
        <div className="regime-title">
          <span className="label">AI 泡沫觸發檢查表（對照 2000，參考）</span>
        </div>
      </div>

      {result && (
        <p className="score num ab-stage">
          <Lamp color={stageColor} /> <b>{result.stage.label}</b>（{result.stage.like}）
          <span className="muted">
            ｜分數 {result.stage.score}／{result.stage.max}（紅 2、橘 1）
          </span>
        </p>
      )}

      <PanelNote>
        <p className="small muted ms-rule">
          2000 年 3 月 10 日 Nasdaq 收在 5,048 點的高點，之後兩年半跌 78%；台股加權 2000-02 的 10,393 點跌到 2001-09 的 3,411 點（−67%）。
          這張表拿當年破裂前後的五個條件對照現在，每列一盞燈：🟢 不像 2000、🟠 開始像、🔴 像 2000 破裂前。紅 2 分、橘 1 分：0–2 分＝擴張期（像 1997–98）、3–5 分＝過熱期（像 1999）、6 分以上＝頂部風險（像 2000 年初）；
          雲端資本支出亮紅燈時，不管分數一律判「破裂訊號」，因為 2000 年對台股殺傷最大的是電信業砍資本支出、供應鏈訂單蒸發，不是網站倒閉。
        </p>
        <p className="small muted ms-rule">
          門檻：①Fed 半年內升息＝橘，升息中又到 {FED_RED}% 以上＝紅；降息不算安全（2001 年降 11 次股市照跌），要配合政策利率面板的「降息性質判定」。
          ②美債 10Y ≥ {TEN_WARN}% 或 3 個月（60 個交易日）升 ≥ {TEN_JUMP_WARN}pp＝橘；≥ {TEN_RED}% 而且 3 個月還升 ≥ {TEN_JUMP_RED}pp＝紅。
          ③四大雲端業者（Amazon、Alphabet、Microsoft、Meta）最近一季的資本支出指引：沒有下修＝綠；有下修但都是供給延遲＝橘；2 家以上因需求下修＝紅（人工每季財報後更新）。
          ④高收益債利差 3 個月擴大 ≥ {HY_WIDEN_WARN}pp＝橘；≥ {HY_RED}% 或 {HY_WIN_RED} 個交易日擴大 ≥ {HY_WIDEN_RED}pp＝紅，紅燈門檻和「美股風險溫度」的信用燈相同（資本支出越來越靠發債，利差擴大＝錢變貴、變難借）。
          ⑤CAPE ≥ {CAPE_WARN}，或等權重 RSP ÷ 市值權重 SPY 半年跌 {Math.abs(BREADTH_DROP)}% 以上（漲勢集中在少數大型股）＝橘；CAPE ≥ {CAPE_RED} 而且漲勢集中＝紅。
        </p>
        <p className="small muted ms-rule">
          限制：門檻是用 2000 年一次經驗訂的，不是回測出來的最佳值，只能當「現在像不像」的對照，不是賣出訊號。
          2000 年那欄由同一組序列在 2000-03-10 取值；高收益債利差序列 2023 年才開始、RSP 2003 年才上市，所以沒有當年數字。
          沒列的兩項（AI 營收追不上資本支出、冷門股蹭 AI 大漲）無法自動量化，只在文字分析討論。
          資料：FRED（Fed 目標區間上緣 DFEDTARU、DGS10、ICE BofA HY OAS）、multpl（Shiller CAPE）、Yahoo（RSP、SPY）、各公司財報電話會議報導。參考、不計分。
        </p>
      </PanelNote>

      {failed.length > 0 && <p className="small warn">載入失敗：{failed.join('、')}</p>}
      {!result ? (
        <p className="cp-msg muted">載入中…</p>
      ) : (
        <ol className="ab-list">
          {result.rows.map((r) => (
            <RowCard key={r.key} r={r} capex={capex} />
          ))}
        </ol>
      )}
    </section>
  );
}
