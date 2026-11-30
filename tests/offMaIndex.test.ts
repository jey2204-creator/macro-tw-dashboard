import { describe, expect, it } from 'vitest';
import { offMaIndex } from '../src/lib/offMaIndex';

const dates = ['2025-04-01', '2025-04-02', '2025-04-07', '2025-04-08', '2025-04-09'];

describe('均線超出窗格提示：用可見範圍右緣那根', () => {
  it('看歷史區間時用右緣日期那根，不用最新一天', () => {
    expect(offMaIndex('2025-04-07', dates)).toBe(2);
  });
  it('右緣落在休市日（美股有、台股沒有的日期）時用之前最後一根', () => {
    expect(offMaIndex('2025-04-04', dates)).toBe(1);
  });
  it('沒有範圍、或右緣超出資料尾端時用最新一根', () => {
    expect(offMaIndex(null, dates)).toBe(4);
    expect(offMaIndex('2026-01-01', dates)).toBe(4);
  });
  it('右緣早於第一根時用第一根；沒有資料回 0', () => {
    expect(offMaIndex('2024-12-31', dates)).toBe(0);
    expect(offMaIndex('2025-04-07', [])).toBe(0);
  });
});
