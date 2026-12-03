import { describe, expect, it } from 'vitest';
import { layoutStacked, placeFromTop } from '../src/lib/markerLabels';

describe('事件標籤排版', () => {
  it('不重疊的留在原位；重疊的往外推一格，不疊的回到原位', () => {
    // 下方（dir=1）：x 10、12、13 互疊，60 不疊；高 10、間距 2 → 每格 12
    const cy = layoutStacked([{ x: 10, w: 20, y: 100 }, { x: 12, w: 20, y: 100 }, { x: 13, w: 20, y: 100 }, { x: 60, w: 20, y: 100 }], 10, 1);
    expect(cy).toEqual([100, 112, 124, 100]);
  });
  it('上方往上推；輸入順序不影響', () => {
    expect(layoutStacked([{ x: 12, w: 20, y: 100 }, { x: 10, w: 20, y: 100 }], 10, -1)).toEqual([88, 100]);
  });
  it('相鄰 K 棒高度不同：基準 y 差一點仍算重疊，會推開', () => {
    expect(layoutStacked([{ x: 10, w: 20, y: 100 }, { x: 15, w: 20, y: 106 }], 10, 1)).toEqual([100, 118]);
    // 差很多就不用推
    expect(layoutStacked([{ x: 10, w: 20, y: 100 }, { x: 15, w: 20, y: 130 }], 10, 1)).toEqual([100, 130]);
  });
  it('碰到折線也會往外推', () => {
    // 折線在 y 105～115 之間經過標籤下方：基準 100 的標籤（高 10）會碰到 → 推到 118 之後不碰
    const band = () => ({ lo: 105, hi: 115 });
    expect(layoutStacked([{ x: 10, w: 20, y: 100 }], 10, 1, 2, band)).toEqual([124]);
    expect(layoutStacked([{ x: 10, w: 20, y: 100 }], 10, -1, 2, band)).toEqual([88]);
    expect(layoutStacked([{ x: 10, w: 20, y: 100 }], 10, 1, 2, () => null)).toEqual([100]);
  });
});

describe('layoutStacked：固定的佔位', () => {
  it('fixed 的不移動，其他標籤讓開它（即使它在右邊、照 x 順序會比較晚放）', () => {
    const cys = layoutStacked(
      [
        { x: 100, w: 30, y: 50 },
        { x: 110, w: 60, y: 50, fixed: true },
      ],
      13,
      -1,
    );
    expect(cys[1]).toBe(50);
    expect(cys[0]).toBe(50 - 15);
  });
});

describe('placeFromTop：被推出窗格頂端的標籤補畫', () => {
  const h = 13;
  const W = 400;
  it('最上面一行沒人就放第一行正中', () => {
    expect(placeFromTop({ x: 100, w: 60, limitY: 200 }, [], h, W)).toEqual({ x: 100, cy: h / 2 + 1 });
  });
  it('第一行被佔：先試左右平移（往右優先），平移不夠才往下', () => {
    const top = { cx: 100, cy: h / 2 + 1, w: 60, h };
    // 重疊 12px → 往右移 12px 就放得下，仍在第一行
    expect(placeFromTop({ x: 150, w: 60, limitY: 200 }, [top], h, W)).toEqual({ x: 162, cy: h / 2 + 1 });
    // 正上方完全重疊、平移半個字寬也不夠 → 往下到不重疊的高度
    const at = placeFromTop({ x: 100, w: 60, limitY: 200 }, [top], h, W)!;
    expect(at.x).toBe(100);
    expect(at.cy - top.cy).toBeGreaterThanOrEqual(h + 2);
    expect(at.cy - top.cy).toBeLessThan(h + 4);
  });
  it('平移不會超出窗格左右', () => {
    const top = { cx: 350, cy: h / 2 + 1, w: 60, h };
    const at = placeFromTop({ x: 368, w: 60, limitY: 200 }, [top], h, W)!;
    expect(at.x + 30).toBeLessThanOrEqual(W);
  });
  it('到自己的符號為止都沒空位就不畫', () => {
    const rows = [0, 1, 2].map((i) => ({ cx: 100, cy: h / 2 + 1 + i * (h + 2), w: 200, h }));
    expect(placeFromTop({ x: 100, w: 60, limitY: 40 }, rows, h, W)).toBeNull();
  });
});
