import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanForSpeech, chunkText } from '../src/utils/tts.ts';

test('seslendirme metni temizlenir', () => {
  assert.equal(cleanForSpeech('**Harika!** 💪 Bugün 120 g protein, 2000 kcal 🔥'), 'Harika! Bugün 120 gram protein, 2000 kalori');
  assert.equal(cleanForSpeech('Squat 80kg'), 'Squat 80 kilo');
});

test('uzun metin cümle sonlarından bölünür', () => {
  const long = Array.from({ length: 30 }, (_, i) => `Bu ${i + 1}. cümle biraz uzunca bir açıklama içeriyor.`).join(' ');
  const parts = chunkText(long, 200);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= 200));
  assert.ok(parts.slice(0, -1).every((p) => /[.!?]$/.test(p)));
  assert.equal(parts.join(' ').replace(/\s+/g, ' '), long);
  assert.deepEqual(chunkText('Kısa.'), ['Kısa.']);
});
