import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toShareItem, aggregate, contributorId, MIN_CONTRIBUTORS, type Entry } from '../lib/prices/community.ts';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 9);

test('toShareItem: kg fiyatı, adet fiyatı ve reddedilenler', () => {
  assert.deepEqual(toShareItem({ match: ' Tavuk  Göğsü ', store: 'Migros', price: 250, grams: 1000 }), { match: 'tavuk göğsü', store: 'Migros', unit: 'kg', unitPrice: 250 });
  assert.deepEqual(toShareItem({ match: 'yumurta 10lu', store: 'BİM', price: 79.9, grams: 0 }), { match: 'yumurta 10lu', store: 'BİM', unit: 'adet', unitPrice: 79.9 });
  assert.equal(toShareItem({ match: 'süt', store: 'Ahmet Bakkal', price: 30, grams: 1000 }), null); // zincir değil
  assert.equal(toShareItem({ match: 'süt', store: 'A101', price: -5, grams: 1000 }), null);
  assert.equal(toShareItem({ match: 'süt', store: 'A101', price: 30, grams: 5 }), null);
  assert.equal(toShareItem({ match: '<script>', store: 'A101', price: 30, grams: 1000 }), null);
  assert.equal(toShareItem({ match: 'x', store: 'A101', price: 30, grams: 1000 }), null);
});

test('contributorId: kararlı ve kimlikten ayrışık', () => {
  assert.equal(contributorId('abc'), contributorId('abc'));
  assert.notEqual(contributorId('abc'), contributorId('abd'));
  assert.ok(!contributorId('abc').includes('abc'));
  assert.equal(contributorId('abc').length, 32);
});

const e = (cid: string, store: string, unitPrice: number, daysAgo = 1, match = 'tavuk göğsü'): Entry =>
  ({ cid, store, unitPrice, match, unit: 'kg', at: NOW - daysAgo * DAY });

test('aggregate: en az 3 farklı kişi, medyan, ucuzdan pahalıya', () => {
  const entries = [
    e('a', 'Migros', 260), e('b', 'Migros', 250), e('c', 'Migros', 270),
    e('a', 'A101', 230), e('b', 'A101', 240), e('d', 'A101', 235),
    e('a', 'BİM', 200), e('b', 'BİM', 205), // yalnızca 2 kişi: gösterilmez
  ];
  const r = aggregate(entries, NOW)['tavuk göğsü|kg'];
  assert.deepEqual(r.map((s) => s.store), ['A101', 'Migros']);
  assert.equal(r[0].median, 235);
  assert.equal(r[1].contributors, 3);
  assert.equal(MIN_CONTRIBUTORS, 3);
});

test('aggregate: aynı kişinin çok kaydı tek kişi sayılır; eski ve uç değerler atılır', () => {
  const entries = [
    e('a', 'Migros', 250), e('a', 'Migros', 251), e('a', 'Migros', 252), // tek kişi
    e('b', 'ŞOK', 240), e('c', 'ŞOK', 245), e('d', 'ŞOK', 9999), e('f', 'ŞOK', 238), // 9999 uç değer
    e('g', 'ŞOK', 100, 45), // 45 gün önce
  ];
  const r = aggregate(entries, NOW)['tavuk göğsü|kg'];
  assert.deepEqual(r.map((s) => s.store), ['ŞOK']);
  assert.equal(r[0].contributors, 3);
  assert.equal(r[0].median, 240);
  assert.deepEqual(aggregate([], NOW), {});
});
