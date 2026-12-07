import { test } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) };
const { saveTemplate, getTemplates, deleteTemplate, templateKcal, MAX_TEMPLATES, TEMPLATES_KEY } = await import('../src/utils/mealTemplates.ts');

test('öğün şablonu kaydet, üzerine yaz, sil', () => {
  mem.clear();
  const egg = { name: 'Haşlanmış yumurta', calories: 155, protein: 13, carbs: 1, fat: 11 };
  const t = saveTemplate('  Kahvaltım ', [egg, { name: 'Ekmek', calories: 80, protein: 3, carbs: 15, fat: 1 }])!;
  assert.equal(t.name, 'Kahvaltım');
  assert.equal(templateKcal(t), 235);
  saveTemplate('kahvaltım', [egg]);
  assert.equal(getTemplates().length, 1);
  assert.equal(getTemplates()[0].items.length, 1);
  deleteTemplate(getTemplates()[0].id);
  assert.equal(getTemplates().length, 0);
  assert.equal(saveTemplate('', [egg]), null);
  assert.equal(saveTemplate('Boş', []), null);
});

test('bozuk/kötü niyetli veri temizlenir, sınır uygulanır', () => {
  mem.clear();
  mem.set(TEMPLATES_KEY, JSON.stringify([{ id: 'a', name: 'X', items: [{ name: 'ok', calories: -5, protein: 'abc', carbs: 1, fat: 1, evil: 1 }, { name: '' }] }, { id: '', name: 'Y', items: [] }, 'çöp']));
  const l = getTemplates();
  assert.equal(l.length, 1);
  assert.deepEqual(l[0].items, [{ name: 'ok', calories: 0, protein: 0, carbs: 1, fat: 1 }]);
  mem.set(TEMPLATES_KEY, '{bozuk');
  assert.deepEqual(getTemplates(), []);
  mem.clear();
  for (let i = 0; i < MAX_TEMPLATES + 3; i++) saveTemplate(`Ş${i}`, [{ name: 'a', calories: 1, protein: 0, carbs: 0, fat: 0 }]);
  assert.equal(getTemplates().length, MAX_TEMPLATES);
});
