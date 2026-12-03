import {
  MismatchDirection,
  type IChartApiBase,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesPrimitive,
  type SeriesAttachedParameter,
  type SeriesType,
  type Time,
} from 'lightweight-charts';

/**
 * 事件標記的文字標籤，自己畫、會互相閃避。
 *
 * 圖表庫的 marker 文字只能置中在該根 K 棒、不會閃避；融資斷頭監測的事件天生擠在一波的幾天內
 * （150 → 140 → 斷頭、限空令／國安基金／清洗完成常同一週），5 年視角一根 K 棒不到 1px，字一定疊。
 * 所以 marker 只畫符號，文字改由這個 primitive 畫：同一側（K 棒上方／下方）的標籤由左到右排，
 * 水平重疊就往外錯開一行；畫面外的不畫。
 */

export interface MarkerLabel {
  time: Time;
  /** 標籤對應的序列值，用來算 y：折線給收盤；K 線時上方的標籤給最高、下方的給最低 */
  value: number;
  text: string;
  color: string;
  /** true＝K 棒上方（符號也在上方），false＝下方 */
  above: boolean;
  /** true＝只佔位不畫：別處（圖表庫）已經畫了字，其他標籤要讓開它；位置固定不會被推走 */
  ghost?: boolean;
}

export interface MarkerLabelStyle {
  background: string;
  fontSize: number;
  fontFamily: string;
}

/**
 * 由左到右排；每個標籤從自己的基準 y 開始，和已放好的標籤重疊就往外（上方往上、下方往下）推一格，
 * 直到不重疊。回傳每個標籤的中心 y。
 * 和單純「行號」不同：相鄰兩根 K 棒高度不同時，同一行的字也可能疊，所以用實際矩形判斷。
 */
export function layoutStacked(
  items: { x: number; w: number; y: number; fixed?: boolean }[],
  h: number,
  dir: 1 | -1,
  gap = 2,
  /** 障礙物（折線）：回傳 x 範圍內線的 y 區間，標籤矩形碰到就再往外推 */
  lineBand?: (x0: number, x1: number) => { lo: number; hi: number } | null,
): number[] {
  // 固定的（佔位用）先放、不移動；其餘由左到右排
  const order = items.map((it, i) => ({ ...it, i })).sort((a, b) => Number(!!b.fixed) - Number(!!a.fixed) || a.x - b.x);
  const placed: { x: number; w: number; cy: number }[] = [];
  const out = new Array<number>(items.length).fill(0);
  const hits = (x: number, w: number, cy: number) => {
    if (placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + gap && Math.abs(p.cy - cy) < h + gap)) return true;
    const band = lineBand?.(x - w / 2, x + w / 2);
    return !!band && cy + h / 2 + gap > band.lo && cy - h / 2 - gap < band.hi;
  };
  for (const it of order) {
    let cy = it.y;
    let guard = 0;
    while (!it.fixed && hits(it.x, it.w, cy) && guard++ < 50) cy += dir * (h + gap);
    placed.push({ x: it.x, w: it.w, cy });
    out[it.i] = cy;
  }
  return out;
}

/**
 * 上方標籤被推出窗格頂端時的補救：由上往下、每 2px 找一個不和已畫標籤重疊的位置；同一高度先試正中，
 * 再試往右、往左平移（最多半個字寬，方塊仍在字的正下方範圍內）。不再閃 K 棒。
 * 到自己的符號為止都沒空位回傳 null＝不畫。
 * 近期事件擠在同一兩週時（例：2026/11 辭任、財報、APEC、復職、九合一），右邊幾筆會一路被推出頂端，
 * 以前直接不畫，方塊在、字不見。
 */
export function placeFromTop(
  it: { x: number; w: number; limitY: number },
  placed: readonly { cx: number; cy: number; w: number; h: number }[],
  h: number,
  width: number,
  gap = 2,
): { x: number; cy: number } | null {
  const shifts = [0];
  for (let d = 4; d <= it.w / 2; d += 4) shifts.push(d, -d);
  for (let cy = h / 2 + 1; cy + h / 2 <= it.limitY; cy += 2) {
    for (const d of shifts) {
      const x = it.x + d;
      if (x - it.w / 2 < 0 || x + it.w / 2 > width) continue;
      if (!placed.some((p) => Math.abs(p.cx - x) < (p.w + it.w) / 2 + gap && Math.abs(p.cy - cy) < h + gap)) return { x, cy };
    }
  }
  return null;
}

type DrawTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

const PAD_X = 3;
const PAD_Y = 1;
/** 符號本身的高度（圖表庫箭頭／方塊約 10～12px）＋間距 */
const SHAPE_OFFSET = 16;

export class MarkerLabels implements ISeriesPrimitive<Time> {
  /** 上一次畫出的標籤框（中心＋寬高，媒體座標）；同窗格後畫的標籤（如基準點）用來閃避 */
  placed: { cx: number; cy: number; w: number; h: number }[] = [];
  private series: ISeriesApi<SeriesType> | null = null;
  private chart: IChartApiBase<Time> | null = null;
  private readonly views: readonly IPrimitivePaneView[];

  constructor(
    private readonly labels: readonly MarkerLabel[],
    private readonly style: MarkerLabelStyle,
  ) {
    const renderer: IPrimitivePaneRenderer = { draw: (target) => this.drawLabels(target) };
    this.views = [{ zOrder: () => 'top', renderer: () => renderer }];
  }

  attached({ series, chart }: SeriesAttachedParameter<Time>): void {
    this.series = series;
    this.chart = chart;
  }

  detached(): void {
    this.series = null;
    this.chart = null;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  private drawLabels(target: DrawTarget): void {
    const s = this.series;
    const chart = this.chart;
    if (!s || !chart) return;
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const { fontSize, fontFamily } = this.style;
      ctx.font = `${fontSize}px ${fontFamily}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const h = fontSize + PAD_Y * 2;
      const ts = chart.timeScale();
      type Placed = { l: MarkerLabel; x: number; y: number; w: number };
      // 折線（或 K 棒含影線）在 x 範圍內的高低：每 3px 取一根換成 y
      const lineBand = (x0: number, x1: number): { lo: number; hi: number } | null => {
        let lo = Infinity;
        let hi = -Infinity;
        for (let x = x0; x <= x1 + 3; x += 3) {
          const logical = ts.coordinateToLogical(Math.min(x, x1));
          if (logical === null) continue;
          const d = s.dataByIndex(Math.round(logical), MismatchDirection.NearestLeft) as { value?: number; close?: number; high?: number; low?: number } | null;
          const v = d?.value ?? d?.close;
          if (v === undefined) continue;
          // K 棒要連影線一起避開：取最高、最低兩個價位
          for (const price of [d?.high ?? v, d?.low ?? v]) {
            const y = s.priceToCoordinate(price);
            if (y === null) continue;
            lo = Math.min(lo, Number(y));
            hi = Math.max(hi, Number(y));
          }
        }
        return lo === Infinity ? null : { lo, hi };
      };
      const collect = (above: boolean, extra: Placed[]): Placed[] => {
        const vis: Placed[] = [...extra];
        for (const l of this.labels) {
          if (l.above !== above || !l.text) continue;
          const x = ts.timeToCoordinate(l.time);
          const y = s.priceToCoordinate(l.value);
          if (x === null || y === null || x < 0 || x > mediaSize.width) continue;
          const w = ctx.measureText(l.text).width + PAD_X * 2;
          // 貼近左右邊緣的字往內收，不被切掉
          vis.push({ l, x: Math.min(Math.max(Number(x), w / 2), mediaSize.width - w / 2), y: Number(y), w });
        }
        return vis;
      };
      this.placed = [];
      const draw = (vis: Placed[], above: boolean): Placed[] => {
        const base = vis.map((p) => ({ x: p.x, w: p.w, y: above ? p.y - SHAPE_OFFSET - h / 2 : p.y + SHAPE_OFFSET + h / 2, fixed: p.l.ghost }));
        const cys = layoutStacked(base, h, above ? -1 : 1, 2, lineBand);
        const overflow: Placed[] = [];
        const ghosts: { cx: number; cy: number; w: number; h: number }[] = [];
        const paint = (p: Placed, cy: number, lx = p.x): void => {
          // 被推離符號很遠（閃 K 棒／其他標籤）時畫一條細線連回符號，才知道是哪一根的
          const anchor = above ? p.y - SHAPE_OFFSET + 4 : p.y + SHAPE_OFFSET - 4;
          const edge = above ? cy + h / 2 : cy - h / 2;
          if (Math.abs(edge - anchor) > 10) {
            ctx.beginPath();
            ctx.moveTo(p.x, anchor);
            ctx.lineTo(p.x, edge);
            ctx.strokeStyle = p.l.color;
            ctx.lineWidth = 1;
            ctx.globalAlpha = 0.5;
            ctx.setLineDash([2, 2]);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
          }
          this.placed.push({ cx: lx, cy, w: p.w, h });
          const left = Math.round(lx - p.w / 2) + 0.5;
          ctx.beginPath();
          ctx.roundRect(left, Math.round(cy - h / 2) + 0.5, p.w, h, 2);
          ctx.fillStyle = this.style.background;
          ctx.fill();
          ctx.fillStyle = p.l.color;
          ctx.fillText(p.l.text, lx, Math.round(cy));
        };
        vis.forEach((p, i) => {
          const cy = cys[i]!;
          if (p.l.ghost) {
            ghosts.push({ cx: p.x, cy, w: p.w, h });
            return;
          }
          if (cy - h / 2 < 0 || cy + h / 2 > mediaSize.height) {
            overflow.push(p);
            return;
          }
          paint(p, cy);
        });
        // 上方被推出窗格頂端的：由上往下找空位補畫，必要時左右平移（連回符號的虛線照畫）
        if (above) {
          for (const p of overflow) {
            const at = placeFromTop({ x: p.x, w: p.w, limitY: p.y - SHAPE_OFFSET }, [...this.placed, ...ghosts], h, mediaSize.width);
            if (at) paint(p, at.cy, at.x);
          }
        }
        return overflow;
      };
      // 下方先排；放不下（超出窗格底）的改放到 K 棒上方那一疊的最外層
      const belowOverflow = draw(collect(false, []), false);
      draw(collect(true, belowOverflow), true);
    });
  }
}
