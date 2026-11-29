import { describe, expect, it } from 'vitest';
import { STALE_RELOAD_MS, shouldReloadOnReturn } from '../src/lib/standalone';

describe('shouldReloadOnReturn', () => {
  it('沒離開過畫面不重載', () => {
    expect(shouldReloadOnReturn(null, 1_000_000)).toBe(false);
  });
  it('離開未滿門檻不重載', () => {
    expect(shouldReloadOnReturn(0, STALE_RELOAD_MS - 1)).toBe(false);
  });
  it('離開滿門檻就重載', () => {
    expect(shouldReloadOnReturn(0, STALE_RELOAD_MS)).toBe(true);
  });
});
