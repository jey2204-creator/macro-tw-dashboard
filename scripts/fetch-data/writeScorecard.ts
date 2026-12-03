import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CalendarFile } from '../../src/shared/calendar';
import { todayInTaipei } from '../../src/shared/dates';
import { outlooksFor } from '../../src/shared/outlook';
import { computeRegime } from '../../src/shared/regime';
import { SCHEDULE } from '../../src/shared/schedule';
import { SCORECARD_FILE, updateScorecard, type ScorecardFile } from '../../src/shared/scorecard';
import type { SummaryFile } from '../../src/shared/types';

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

/** 更新「公布前預估 vs 公布後實際」紀錄；回傳 [有預估, 有實際] 筆數 */
export async function writeScorecard(outDir: string, now = new Date()): Promise<[number, number]> {
  const summary = await readJson<SummaryFile>(path.join(outDir, 'summary.json'));
  if (!summary) throw new Error('沒有 summary.json');
  const calendar = await readJson<CalendarFile>(path.join(outDir, 'calendar.json'));
  const file = path.join(outDir, SCORECARD_FILE);
  const prevRaw = await readJson<ScorecardFile>(file);
  const prev = prevRaw?.schemaVersion === 1 && prevRaw.records ? prevRaw : null;
  const regime = computeRegime(summary, todayInTaipei(now));
  const next = updateScorecard(prev, regime, outlooksFor(regime, now, calendar), now, SCHEDULE);
  await writeFile(`${file}.tmp`, JSON.stringify(next));
  await rename(`${file}.tmp`, file);
  const recs = Object.values(next.records);
  return [recs.filter((r) => r.pre).length, recs.filter((r) => r.post).length];
}
