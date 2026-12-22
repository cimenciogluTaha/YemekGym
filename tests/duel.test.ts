import test from 'node:test';
import assert from 'node:assert/strict';
import { todayScore, duelResult } from '../src/utils/duel';
import { rankScore, rankSteps, MAX_RANK_STEPS } from '../src/utils/rankScore';
import { readFileSync } from 'node:fs';
import { readAnalysis } from '../src/utils/trendAnalysis';

const now = new Date(2026, 11, 22, 18, 0);
test('düello puanı yalnızca bugün güncellenmiş profilden okunur', () => {
  assert.equal(todayScore({ score: 748, updatedAt: new Date(2026, 11, 22, 9).toISOString() }, now), 748);
  assert.equal(todayScore({ score: 0, updatedAt: new Date(2026, 11, 22, 9).toISOString() }, now), 0);
  assert.equal(todayScore({ score: 900, updatedAt: new Date(2026, 11, 21, 23).toISOString() }, now), null);
  for (const p of [null, undefined, {}, { score: 5 }, { score: 5, updatedAt: 'bozuk' }, { score: -1, updatedAt: now.toISOString() }]) assert.equal(todayScore(p as any, now), null);
});
test('düello sonucu', () => {
  assert.equal(duelResult(10, 5), 'win');
  assert.equal(duelResult(null, 5), 'lose');
  assert.equal(duelResult(null, null), 'tie');
});
test('eksik alanlı yapay zekâ yorumu ekranı çökertmez', () => {
  assert.deepEqual(readAnalysis({ headline: 'A', isAI: true }), { headline: 'A', insights: [], suggestion: '', isAI: true });
  assert.deepEqual(readAnalysis({ headline: 'A', insights: ['x', null, 3, ' '], suggestion: 'b', isAI: false })?.insights, ['x']);
  for (const v of [null, 'x', {}, { isAI: true }, { headline: 'A' }]) assert.equal(readAnalysis(v), null);
});
test('sıralama puanı: adım üst sınırı ve en çok 30 günlük seri', () => {
  assert.equal(rankScore(4321, 2), 748);
  assert.equal(rankScore(0, 365), rankScore(0, 30));
  assert.equal(rankSteps(4321, 0), 4321);
  assert.equal(rankSteps(0, 4321), 4321); // web oturumu telefonun değerini sıfırlamaz
  assert.equal(rankSteps(9e9, NaN), MAX_RANK_STEPS);
  assert.equal(rankSteps(NaN, -5), 0);
});
test('elle eklenen adım liderlik puanına karışmaz', () => {
  const s = readFileSync('src/components/MainLayout.tsx', 'utf8');
  const i = s.indexOf('const sensor = todayWatchSteps();'), j = s.indexOf('fsSetDoc(ref', i);
  assert.ok(i > 0 && j > i && !s.slice(i, j + 300).includes('dailyLog.stepsCount'));
});
