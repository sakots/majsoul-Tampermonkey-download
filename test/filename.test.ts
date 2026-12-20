import assert from 'node:assert/strict';
import test from 'node:test';
import { replayFilename } from '../src/converter.ts';

const end = Date.parse('2026-12-20T15:05:09Z') / 1000;
for (const [players, mode, expected] of [[4, 1, '4-E'], [4, 2, '4-S'], [3, 11, '3-E'], [3, 12, '3-S']] as const) {
  test(`日本時間の日付をまたぐ対局のファイル名: ${expected}`, () => {
    assert.equal(replayFilename(end, players, mode), `2026-12-21-00-05-09-${expected}.json`);
  });
}
