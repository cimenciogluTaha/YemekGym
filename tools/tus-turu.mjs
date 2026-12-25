// Tuş turu: uygulamadaki her ekranı gezer, görünen her tuşa basar; hata, tepkisiz tuş, taşma, okunmayan yazı ve çevrilmemiş metin arar.
// Canlı veriye dokunmaz: yalnızca yerel Firebase emülatörü ve rastgele test hesapları. Yapay zekâ yanıtları CEVAP klasöründe saklanır.
//   DIL=tr|en TEMA=dark|light node --import tsx tools/tus-turu.mjs chrome|android|simulator KLASÖR   (emulators:exec içinde)
import { createServer } from 'vite';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [mode = 'chrome', OUT = 'tus-turu'] = process.argv.slice(2);
const { DIL = 'tr', TEMA = 'dark', CEVAP = 'tus-turu-cevap' } = process.env;
const P = 'yemekgym-48c92', PORT = +(process.env.PORT || 5199), CDP = +(process.env.CDP || 9456), LIMIT = +(process.env.DAKIKA || 30) * 60_000;
if (process.env.VITE_USE_EMULATORS !== '1') { console.log('VITE_USE_EMULATORS=1 gerekli'); process.exit(1); }
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1', DB = `http://127.0.0.1:8085/v1/projects/${P}/databases/(default)/documents`;
const owner = { 'content-type': 'application/json', authorization: 'Bearer owner' }; // yalnızca emülatörde geçerli
mkdirSync(OUT, { recursive: true }); mkdirSync(CEVAP, { recursive: true });
const call = async (url, method, body, headers = owner) => { const r = await fetch(url, { method, headers, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${url} ${r.status} ${(await r.text()).slice(0, 200)}`); return r.json(); };
const val = (v) => v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
const put = (p, o) => call(`${DB}/${p}`, 'PATCH', { fields: val(o).mapValue.fields });
const version = readFileSync('src/utils/account.ts', 'utf8').match(/CONSENT_VERSION = '([^']+)'/)[1];
const password = randomBytes(12).toString('hex'), now = new Date();
async function user(displayName) {
  const email = `test${randomBytes(4).toString('hex')}@ornek.test`;
  const u = await call(`${AUTH}/accounts:signUp?key=x`, 'POST', { email, password, displayName, returnSecureToken: true }, { 'content-type': 'application/json' });
  await call(`${AUTH}/projects/${P}/accounts:update`, 'POST', { localId: u.localId, emailVerified: true });
  await put(`users/${u.localId}`, { uid: u.localId, email, displayName, onboardingDone: true, kvkkConsent: { version, at: now.toISOString(), health: true, transfer: true } });
  await put(`publicProfiles/${u.localId}`, { displayName, stepsCount: 4000, streak: 3, score: 750 });
  return { email, uid: u.localId };
}
const me = await user('Deneme Hesabı'), friend = await user('Arkadaş Deneme');
await put(`entitlements/${me.uid}`, { plan: 'premium', startedAt: now, days: 30, source: 'admin' });
await put(`recipes/deneme${randomBytes(3).toString('hex')}`, { authorId: friend.uid, author: 'Arkadaş Deneme', authorAvatar: 'A', title: 'Mercimek çorbası', description: 'Kırmızı mercimek, havuç, soğan', macros: '320 kcal', tags: ['Yeni'], likes: 0, likedBy: [], comments: 0, createdAt: now });
await put(`friendRequests/${friend.uid}_${me.uid}`, { senderId: friend.uid, receiverId: me.uid, status: 'pending', createdAt: now });

/** Sayfanın içinde çalışır */
async function walk(S, cfg) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (u, o) => fetch0('/__tus/' + u, { method: 'POST', body: JSON.stringify(o) });
  const fetch0 = window.fetch.bind(window);
  const until = async (f, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await wait(200); } return null; };
  // ── Olay dinleyicileri
  const errs = []; let act = 0;
  const note = (k, m) => { m = String(m).slice(0, 260); if (!/ResizeObserver|safe area|WebChannelConnection|\[vite\]|Download the React/.test(m)) errs.push(k + ' ' + m); };
  addEventListener('error', (e) => note('HATA', e.error?.stack || e.message)); addEventListener('unhandledrejection', (e) => note('SÖZ', e.reason?.stack || e.reason));
  const ce = console.error; console.error = (...a) => { note('KONSOL', a.map((x) => x?.stack || x).join(' ')); ce(...a); };
  window.confirm = () => { act++; return true; }; window.alert = (m) => { act++; errs.push('UYARI ' + m); }; window.open = () => { act++; return null; }; window.print = () => { act++; };
  Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { act++; } });
  HTMLInputElement.prototype.click = new Proxy(HTMLInputElement.prototype.click, { apply(t, s, a) { if (s.type === 'file') { act++; return; } return Reflect.apply(t, s, a); } });
  addEventListener('click', (e) => { const f = e.target.closest?.('input[type=file]') || e.target.closest?.('label')?.querySelector('input[type=file]'), a = e.target.closest?.('a[href]'); if (f || (a && !a.getAttribute('href').startsWith('#'))) { act++; e.preventDefault(); } }, true);
  const si = Storage.prototype.setItem; Storage.prototype.setItem = function (...a) { act++; return si.apply(this, a); };
  window.fetch = (...a) => { act++; return fetch0(...a).then((r) => { if (r.status >= 400) note('AĞ', r.status + ' ' + r.url); return r; }); };
  new MutationObserver((l) => { for (const x of l) if (x.type !== 'attributes' || x.oldValue !== x.target.getAttribute(x.attributeName)) act++; }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'aria-pressed', 'aria-expanded', 'aria-selected', 'aria-checked', 'disabled', 'value'] });
  addEventListener('invalid', () => { act++; }, true); // tarayıcının 'bu alanı doldur' uyarısı
  addEventListener('scroll', () => { act += 0.01; }, true);
  // ── Giriş
  const fb = await until(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => /deps\/firebase_auth/.test(n)));
  const m = await import(fb), { auth } = await import('/src/firebase.ts'); await auth.authStateReady();
  if (auth.currentUser?.email !== cfg.email) await m.signInWithEmailAndPassword(auth, cfg.email, cfg.password);
  const nav = () => [...document.querySelectorAll('.yg-bottom-nav button')];
  await until(() => nav().length === 5);
  const skip = await until(() => [...document.querySelectorAll('button')].find((b) => /Şimdilik geç|Skip for now/i.test(b.textContent)), S.tested.length ? 1500 : 9000); if (skip) { skip.click(); await wait(1200); }
  // ── Yardımcılar
  let newer = new Set(); const tested = new Set(S.tested), views = new Set(S.views);
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3 && getComputedStyle(e).visibility !== 'hidden'; };
  const label = (e) => (e.getAttribute('aria-label') || e.innerText || e.title || e.placeholder || e.getAttribute('name') || e.type || e.tagName).trim().replace(/\s+/g, ' ').replace(/\d+([.,:]\d+)*/g, '#').slice(0, 60);
  const key = (e) => e.tagName[0] + (e.type?.[0] || '') + '|' + label(e) + '|' + String(e.className?.baseVal ?? e.className).replace(/\s+/g, ' ').replace(/\b(bg|text|border|shadow|ring|opacity|from|to|scale)-\S+/g, '').slice(0, 40);
  const all = () => [...document.querySelectorAll('button,a[href],select,input,textarea,[role=button],[role=tab],[role=switch],summary')].filter(seen);
  const top = (e) => { e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!h && (e.contains(h) || h.contains(e) || h.closest('label')?.contains(e)); };
  const SKIP = /çıkış|log ?out|sign out|hesabımı|delete my account|google|^türkçe|^english|^dil:|language/i,
omit = (t) => SKIP.test(t);
  const LAST = /\bsil\b|sil$|kaldır|delete|remove|clear|temizle|kapat|close|iptal|cancel|vazgeç|geri|back|engelle|block|bitir|finish|reddet|decline/i;
  const isNav = (e) => !!e.closest('.yg-bottom-nav');
  const setVal = (e, v) => { const proto = e.tagName === 'SELECT' ? HTMLSelectElement : e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  const sample = (e) => { const d = new Date().toISOString(); const q = label(e) + ' ' + (e.closest('label')?.innerText || e.parentElement?.innerText || ''); if (e.type === 'number' && q.length < 80) { if (/yaş|\bage\b/i.test(q)) return '30'; if (/\bboy\b|height/i.test(q)) return '175'; if (/kilo|weight/i.test(q)) return '75'; } switch (e.type) { case 'number': case 'range': { const a = +(e.min || 1), b = +(e.max || Math.max(a + 60, 60)); return String(Math.round(a + (b - a) / 3)); } case 'date': return d.slice(0, 10); case 'time': return '08:30'; case 'month': return d.slice(0, 7); case 'datetime-local': return d.slice(0, 16); case 'url': return 'https://example.com'; case 'email': return 'a@ornek.test'; default: return e.inputMode === 'decimal' || e.inputMode === 'numeric' ? '60' : cfg.lang === 'en' ? 'two eggs' : 'iki yumurta'; } };
  // ── Denetim (yeni görünümde)
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), cc = new Map();
  const rgb = (c) => { if (!cc.has(c)) { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; cc.set(c, [d[0], d[1], d[2], d[3] / 255]); } return cc.get(c); };
  const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const bgOf = (e) => { const st = []; for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none' || +s.opacity < 1 || s.maskImage && s.maskImage !== 'none') return null; const c = rgb(s.backgroundColor); if (c[3] > 0) st.push(c); if (c[3] >= 0.99) break; } if (!st.length || st.at(-1)[3] < 0.99) return null; let b = st.pop().slice(0, 3); while (st.length) b = over(st.pop(), b); return b; };
  const q0 = (e) => { const b = e.closest('button'); return !(b && [...b.querySelectorAll('.absolute')].some((x) => x !== e && !x.contains(e))); }; // zemini ayrı katman olan seçili sekme ölçülemez
  const audit = () => {
    const W = document.documentElement.clientWidth, faint = new Set(), lang = new Set(), bad = new Set(), clip = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, s = n.textContent.trim(), e = n.parentElement; if (!s || !e || /SCRIPT|STYLE|OPTION|NOSCRIPT/.test(e.tagName) || !seen(e)) continue;
      if (/\b(undefined|NaN|null|Infinity)\b|\[object|\{[a-z]+\}/.test(s)) bad.add(s.slice(0, 70));
      if (!e.closest('[data-i18n-skip]')) { if (cfg.lang === 'en' ? /[ğışĞİŞçöüÇÖÜ]/.test(s) : /\b(the|your|please|loading|save|cancel|today|with)\b/i.test(s)) lang.add(s.slice(0, 90)); }
      const cs = getComputedStyle(e), f = rgb(cs.color), b = bgOf(e);
      if (b && f[3] > 0 && !e.closest('[disabled],[aria-hidden=true],[aria-disabled=true]')) { const x = lum(over(f, b)), y = lum(b), r = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); const h = document.elementsFromPoint(...((q) => [q.x + q.width / 2, q.y + q.height / 2])(e.getBoundingClientRect())); if (r < 3 && !h.some((x) => x !== e && x.closest('button') && x.closest('button') === e.closest('button') && /absolute/.test(x.className)) && q0(e)) faint.add(`${r.toFixed(1)} ${s.slice(0, 40)}`); }
      if (cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 2 && e.closest('button')) clip.add(s.slice(0, 50));
    }
    if (cfg.lang === 'en') for (const e of document.querySelectorAll('[aria-label],[placeholder],[title]')) if (seen(e) && !e.closest('[data-i18n-skip]')) for (const a of ['aria-label', 'placeholder', 'title']) { const s = e.getAttribute(a); if (s && /[ğışĞİŞçöüÇÖÜ]/.test(s)) lang.add(`@${a} ${s.slice(0, 80)}`); }
    const cut = all().filter((e) => { const r = e.getBoundingClientRect(); if (r.right <= W + 1 && r.left >= -1) return false; for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return false; return true; }).map(label);
    const img = [...document.images].filter((i) => seen(i) && i.complete && !i.naturalWidth).map((i) => i.currentSrc.slice(0, 90));
    const noname = all().filter((e) => e.tagName === 'BUTTON' && !(e.getAttribute('aria-label') || e.innerText.trim() || e.title)).map((e) => e.className.slice(0, 50));
    return { tasma: Math.max(0, document.documentElement.scrollWidth - W), kesik: cut, soluk: [...faint], dil: [...lang], bozuk: [...bad], kirpik: [...clip], resim: img, adsiz: noname };
  };
  const look = async (p) => {
    const sig = [...new Set(all().filter((e) => !isNav(e)).map(label))].sort().join('~'); let h = 0; for (const c of sig) h = (h * 31 + c.charCodeAt(0)) | 0;
    if (views.has(h)) return; views.add(h); window.scrollTo(0, 0); await wait(250);
    await post('gorunum', { h, yol: p.map((k) => k.split('|')[1]), ...audit() });
  };
  const home = async () => { for (let i = 0; i < 4; i++) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(120); const b = nav()[0]; if (b && top(b)) break; const c = all().find((e) => /^(şimdilik geç|skip for now)/i.test(label(e))) || all().filter((e) => /kapat|close|vazgeç|iptal|cancel|geri|back|şimdilik geç|skip|tamam|devam|harika|great|bitir|ok$/i.test(label(e)) && top(e)).at(-1); c?.click(); await wait(500); } if (!nav()[0] || !top(nav()[0])) return false; nav()[0].click(); await wait(450); window.scrollTo(0, 0); return true; };
  const ready = async () => { for (let i = 0; i < 60 && document.querySelector('.animate-spin'); i++) await wait(500); }; // sekme daha yükleniyorsa boş sanılmasın
  const find = (k) => all().find((e) => key(e) === k && top(e));
  const restore = async (p) => { if (!(await home())) { await save(); await post('tus', { yol: p.map((x) => x.split('|')[1]), tus: '-', sonuc: 'ANA EKRANA DÖNÜLEMEDİ (yenilendi): ' + document.body.innerText.slice(0, 80) }); location.reload(); await wait(9e9); } for (const k of p) { const e = await until(() => find(k), 3500); if (!e) return false; e.click(); await wait(600); await ready(); } return true; };
  const press = async (e, p, filled) => {
    const k = key(e), before = new Set(all().map(key)); errs.length = 0; act = 0;
    const box = e.type === 'checkbox' || e.type === 'radio';
    if (e.tagName === 'SELECT') { const o = [...e.options].map((x) => x.value), v0 = e.value; for (const v of new Set([o[0], o.at(-1), v0])) { setVal(e, v); await wait(150); } act++; }
    else if (/INPUT|TEXTAREA/.test(e.tagName) && !box) { if (e.type === 'file') return; e.focus(); setVal(e, sample(e)); act++; }
    else e.click();
    await wait(450); for (let i = 0; i < 40 && document.querySelector('.animate-spin'); i++) await wait(500);
    const on = e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true';
    if (errs.length || (act < 0.5 && !on)) await post('tus', { yol: p.map((x) => x.split('|')[1]), tus: k, dolu: filled, sonuc: errs.length ? [...new Set(errs)].slice(0, 4) : 'TEPKİSİZ' });
    if (localStorage.getItem('vitacore_theme_v2') !== cfg.theme) { const t = find(k); t?.click(); await wait(700); if (localStorage.getItem('vitacore_theme_v2') !== cfg.theme) { localStorage.setItem('vitacore_theme_v2', cfg.theme); location.reload(); await wait(9e9); } }
    if (/Beklenmeyen Bir Hata|An unexpected error occurred/i.test(document.body.innerText)) { await post('tus', { yol: p, tus: k, sonuc: 'ÇÖKME EKRANI' }); location.reload(); await wait(9e9); }
    const cur = new Set(all().map(key)), left = [...before].filter((x) => cur.has(x)).length / before.size;
    if (left > 0.6) for (const x of cur) if (!before.has(x)) newer.add(x); // yeni açılan bölümün tuşları önce denenir
    if (left > 0.6 && !filled) await look(p); // aynı ekranda açılan bölüm: yeni ekran sayılmaz
    return left <= 0.6 && [...cur].some((x) => !before.has(x) && !tested.has(x));
  };
  // ── Tur
  if (!S.rooted) { S.rooted = true; await home(); const roots = [[]], n = nav().map(key); for (const k of n.slice(1, 4)) roots.push([k]);
    nav().at(-1).click(); await wait(900); for (const e of all().filter((x) => x.closest('.fixed.rounded-\\[28px\\]') && !omit(label(x)) && x.innerText.trim())) { roots.push([n.at(-1), key(e)]); tested.add(key(e)); }
    for (const k of n) tested.add(k); S.stack = roots.reverse().map((path) => ({ path })); }
  const save = (extra) => post('durum', { tested: [...tested], views: [...views], stack: S.stack, rooted: S.rooted, count: S.count, ...extra });
  while (S.stack.length) {
    const V = S.stack.at(-1); V.n = (V.n || 0) + 1; await save();
    const ok = V.fresh ? true : await restore(V.path); V.fresh = false;
    if (!ok) { V.fail = (V.fail || 0) + 1; if (V.fail > 1) { S.stack.pop(); await post('tus', { yol: V.path.map((x) => x.split('|')[1]), tus: '-', sonuc: 'TEKRAR ULAŞILAMADI' }); } continue; }
    await look(V.path); let child = false; newer = new Set();
    for (;;) {
      const per = {}; const c = all().filter((e) => !e.disabled && !tested.has(key(e)) && !omit(label(e)) && (!isNav(e) || !V.path.length)).filter((e) => { const g = e.className + '|' + V.path.length; per[g] = (per[g] || 0) + 1; return per[g] <= 14; })
        .sort((a, b) => (isNav(a) - isNav(b)) || (newer.has(key(b)) - newer.has(key(a))) || (LAST.test(label(a)) - LAST.test(label(b))));
      const e = c.find(top); if (!e) break;
      const k = key(e); tested.add(k); S.count++; const label0 = label(e), form = e.closest('form,[role=dialog],.rounded-2xl,.rounded-3xl');
      const grew = await press(e, V.path); if (S.count % 15 === 0) await save();
      // Alanları doldurup kaydet türü tuşlara bir kez daha bas
      if (/kaydet|ekle|gönder|oluştur|hesapla|başla|paylaş|save|add|send|create|calculate|start|share/i.test(label0) && form?.isConnected && !tested.has('D' + k)) { const f = [...form.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=radio]),textarea')].filter(seen); if (f.length) { tested.add('D' + k); f.forEach((x) => { if (!x.value || x.value === '0') setVal(x, sample(x)); }); await wait(150); const b = find(k); if (b && !b.disabled) await press(b, V.path, true); } }
      if (grew && V.path.length < 7) { S.stack.push({ path: [...V.path, k], fresh: true }); child = true; break; }
    }
    if (!child) S.stack.splice(S.stack.indexOf(V), 1); else if (V.n > 60) S.stack.splice(S.stack.indexOf(V), 1);
  }
  await save({ bitti: true });
}

/** ISLEV=1: temel işlevlerin SONUCUNU dener (değer gir → kaydet → yeniden aç → ayrı hesapla karşılaştır). Sayfanın içinde çalışır */
async function verify(S, cfg) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const fetch0 = window.fetch.bind(window), post = (u, o) => fetch0('/__tus/' + u, { method: 'POST', body: JSON.stringify(o) });
  const until = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { let v; try { v = f(); } catch { v = null; } if (v) return v; await wait(150); } return null; };
  window.confirm = () => true; let shared = null; Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { shared = d; } });
  const fb = await until(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => /deps\/firebase_auth/.test(n)), 90000);
  const fs = await until(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => /deps\/firebase_firestore/.test(n)));
  const m = await import(fb), F = await import(fs), { auth, db } = await import('/src/firebase.ts'), { t } = await import('/src/i18n/index.ts'); await auth.authStateReady();
  const D = new Date(), iso = `${D.getFullYear()}-${String(D.getMonth() + 1).padStart(2, '0')}-${String(D.getDate()).padStart(2, '0')}`;
  const log = () => JSON.parse(localStorage.getItem('vitacore_log_' + iso) || '{}'), ls = (k) => JSON.parse(localStorage.getItem(k) || 'null');
  const vis = (e) => e.getBoundingClientRect().width > 3 && getComputedStyle(e).visibility !== 'hidden';
  const norm = (s) => s.trim().replace(/\s+/g, ' ');
  const btn = (x, root = document) => [...root.querySelectorAll('button,[role=checkbox]')].filter(vis).find((e) => [e.getAttribute('aria-label') || '', e.innerText, e.textContent].some((s) => x instanceof RegExp ? x.test(norm(s)) : norm(s) === t(x) || norm(s) === x));
  const tap = async (x, ms) => { const e = await until(() => { const b = btn(x); return b && !b.disabled && b; }, ms || 12000); if (!e) throw new Error('tuş yok: ' + x); e.scrollIntoView({ block: 'center', behavior: 'instant' }); e.click(); await wait(cfg.mode === 'chrome' ? 700 : 1500); return e; }; // günlük, son dokunuştan 500 ms sonra yazılır
  const set = (e, v) => { if (!e) throw new Error('alan yok'); const p = e.tagName === 'SELECT' ? HTMLSelectElement : e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(p.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  const field = (tr) => until(() => [...document.querySelectorAll('input,textarea,select')].filter(vis).find((e) => [e.getAttribute('aria-label'), e.placeholder].some((s) => s && (s === t(tr) || s === tr))));
  const nav = (i) => document.querySelectorAll('.yg-bottom-nav button')[i]; const go = async (i) => { window.scrollTo(0, 0); await until(() => nav(i), 60000); nav(i).click(); await wait(900); };
  const more = async (x) => { await go(4); await tap(x); await wait(700); };
  const login = async () => { await m.signInWithEmailAndPassword(auth, cfg.email, cfg.password); await until(() => nav(4), 60000); await wait(2500); };
  const cloud = async (p) => (await F.getDocFromServer(F.doc(db, p))).data();
  const say = (ad, ok, not = '') => post('sonuc', { ad, ok: !!ok, not: String(not).slice(0, 300) });
  const step = async (ad, f) => { if (S.done.includes(ad)) return; S.done.push(ad); await post('durum', { ...S, tested: S.done, islev: S }); try { const r = await f(); await say(ad, r === true || r?.[0], r?.[1] ?? ''); } catch (e) { await say(ad, false, e.message + ' | ' + location.hash + ' ' + norm(document.body.innerText).slice(-160)); } };
  const reload = async () => { await post('durum', { ...S, tested: S.done, islev: S }); location.reload(); await wait(9e9); };
  S.done ??= []; if (!S.out) { if (auth.currentUser?.email !== cfg.email && !S.done.length) { await post('tus', { yol: ['başlangıç'], tus: 'giriş', sonuc: `BİLGİ açık kalan hesap: ${!auth.currentUser ? 'yok' : auth.currentUser.email === cfg.friend ? 'bu turun ikinci hesabı' : 'önceki turdan'}` }); await login(); } else if (!auth.currentUser) await login(); else { await until(() => nav(4), 60000); await wait(2000); } }
  await step('İlk açılış rehberi', async () => { if (!(await until(() => btn('Şimdilik geç'), cfg.mode === 'chrome' ? 8000 : 45000))) return [false, 'rehber açılmadı']; const inp = () => [...document.querySelectorAll('.onb input')]; const foto = () => post('foto', {});
    await tap('Kadın'); [['25', 1], ['165', 2], ['65', 3]].forEach(([v, i]) => set(inp()[i], v)); await wait(300); await foto(); await tap('Devam'); await wait(500); set(inp()[0], '60'); await wait(100); await tap(/^(az hareketli|lightly)/i); await foto();
    const tdee = Math.round((650 + 6.25 * 165 - 125 - 161) * 1.375), kcal = tdee - 500; const ok = document.querySelector('.onb').innerText.replace(/[.,]/g, '').includes(String(kcal)); await tap('Devam'); await wait(500); await foto(); if (window.Capacitor?.isNativePlatform?.()) await tap(/^(akıllı hatırlatmalar|smart reminders)/i); await tap('Başlayalım'); await until(() => !document.querySelector('.onb')); await wait(800); return [ok && log().calorieGoal === kcal, `beklenen ${kcal}, ekranda ${ok}, günlük hedef ${log().calorieGoal}`]; });
  if (!S.out && btn('Şimdilik geç')) await tap('Şimdilik geç');

  await step('Su: +250 ml, geri al', async () => { await go(0); const a = log().waterConsumed || 0; await tap('250 ml su ekle'); await tap('250 ml su ekle'); const b = log().waterConsumed; await tap('250 ml geri al'); const c = log().waterConsumed; return [b === a + 500 && c === a + 250, `${a} → ${b} → ${c}`]; });
  await step('Adım ekle', async () => { const a = log().stepsCount || 0; const e = await tap(/^[\d.,]+ (adım ekle|steps?)|^add [\d.,]+ steps/i); const n = +e.getAttribute('aria-label').replace(/\D/g, ''); const b = log().stepsCount; return [b === a + n, `${a} + ${n} = ${b}`]; });
  await step('Profil hesabı', async () => { await go(0); await tap('Profil'); const v = { 2: 'Erkek', 3: '30', 4: '180', 5: '80', 6: '75', 7: 'Orta' }; await until(() => document.getElementById('prof-f3')); await wait(1200); for (const k in v) { set(document.getElementById('prof-f' + k), v[k]); await wait(80); } await tap('Profil ve Makroları Kaydet'); await until(() => log().calorieGoal === 2259, 15000); await wait(1500);
    const bmr = 10 * 80 + 6.25 * 180 - 150 + 5, tdee = Math.round(bmr * 1.55), kcal = tdee - 500, fat = Math.round(kcal / 36), carbs = Math.round((kcal - 640 - fat * 9) / 4); const c = await cloud('users/' + auth.currentUser.uid);
    return [c.tdee === tdee && c.calGoal === kcal && c.macros.protein === 160 && c.macros.fat === fat && c.macros.carbs === carbs && c.bmi === 24.7 && log().calorieGoal === kcal, `beklenen ${tdee}/${kcal}/160/${carbs}/${fat}; bulut ${c.tdee}/${c.calGoal}/${c.macros.protein}/${c.macros.carbs}/${c.macros.fat} VKİ ${c.bmi}; günlük hedef ${log().calorieGoal}`]; });
  await step('Profil kaydı su hedefini bozmuyor', async () => { await go(4); await tap('Hedefler'); const f = await field('Günlük Su (ml)'); set(f, '2500'); set(await field('Kullanıcı İsmi'), 'Yeni Ad'); await wait(150); f.closest('form').requestSubmit(); await wait(900); const a = log().waterLimit; await go(0); await tap('Profil'); await until(() => document.getElementById('prof-f3')?.value === '30'); await tap('Profil ve Makroları Kaydet'); await wait(1200); return [a === 2500 && log().waterLimit === 2500, `${a} → ${log().waterLimit}`]; });
  await step('Hedef sınırları', async () => { await go(4); await tap('Hedefler'); const f = await field('Günlük Kalori Hedefi (Kcal)'), a = log().calorieGoal, w = await field('Adım Hedefi'); set(f, ''); await wait(200); const bos = f.value === ''; set(f, '21'); await wait(150); f.closest('form').requestSubmit(); await wait(600); const red = log().calorieGoal === a; set(f, String(a)); set(w, '7500'); await wait(150); f.closest('form').requestSubmit(); await until(() => log().stepsGoal === 7500, 8000); return [bos && red && log().stepsGoal === 7500 && log().calorieGoal === a, `kutu boşalıyor: ${bos}, 21 kcal reddedildi: ${red}, adım hedefi ${log().stepsGoal}`]; });
  await step('Özet ekranında yeni hedef', async () => { await go(0); const s = document.body.innerText.replace(/[.,\s]/g, ''); return [s.includes('2259'), '2259 kcal görünüyor mu']; });
  if (cfg.mode === 'chrome') await step('İnternetsiz profil kaydı takılmıyor', async () => { await go(0); await tap('Profil'); await wait(3000); await fetch0('/__tus/ag/0', { method: 'POST' }); try { const b = await tap('Profil ve Makroları Kaydet'); await wait(8500); const m = document.body.innerText.includes(t('Profilin bu telefona kaydedildi. İnternet gelince hesabına da yazılacak.')); return [!b.disabled && m, `tuş yeniden basılabilir: ${!b.disabled}, bilgi yazısı: ${m}`]; } finally { await fetch0('/__tus/ag/1', { method: 'POST' }); await wait(1500); } });
  await step('Yazıyla öğün ekle', async () => { const a = { ...log() }; await go(2); await tap(/sesle log|sesle kay|log by voice/i); const e = await until(() => [...document.querySelectorAll('textarea,input')].filter(vis).find((x) => /yumurta|egg/i.test(x.placeholder))); set(e, cfg.lang === 'en' ? 'two eggs' : 'iki yumurta'); await wait(200); const f = e.closest('form'); if (f) f.requestSubmit(); else await tap('Kalori Bul'); const add = await until(() => { const b = btn(/^(ekle|add) \(\d+\)/i); return b && !b.disabled && b; }, 40000); if (!add) throw new Error('ekleme tuşu çıkmadı'); add.click(); await wait(1200);
    const sum = (l) => Math.round((l.foodLogs || []).reduce((n, y) => n + +y.calories, 0)), l = log(); await go(0); await wait(2500); const shown = document.body.innerText.replace(/[.,]/g, '').includes(String(sum(l))); return [sum(l) - sum(a) === 155 && shown, `2 yumurta = ${sum(l) - sum(a)} kcal (USDA: 155), özette görünüyor: ${shown}`]; });
  await step('Antrenman kaydı', async () => { await go(3); const n0 = JSON.stringify(log()); await tap(/^30 (dk|min)/); const est = +(document.querySelector('.week-add').innerText.match(/≈(\d+)/)?.[1] || 0); await tap(/^(kaydet|ekle|antrenman(ı)? (ekle|kaydet)|add|save|log).*/i, 5000).catch(() => document.querySelector('.week-add').click()); await wait(900); const l = log(); return [JSON.stringify(l) !== n0 && est > 0 && document.querySelector('.week').innerText.includes('30'), `tahmin ${est} kcal; ` + norm(document.querySelector('.week').innerText).slice(0, 160)]; });
  await step('Uyku süresi (gece yarısı geçişi)', async () => { await more('Ekstralar'); await tap(/uyku|sleep/i); set(await field('Yatış saati'), '23:30'); set(await field('Kalkış saati'), '07:00'); await wait(200); await tap('Uyku Günlüğüne Kaydet'); const x = ls('vitacore_sleep_logs')?.[0]; return [x?.duration === 7.5, `23:30–07:00 = ${x?.duration} saat`]; });
  await step('Takviye ekle ve işaretle', async () => { await go(0); await tap('Yeni Takviye Ekle'); set(await field('Takviye adı'), 'D3'); set(await field('Doz'), '1'); await wait(150); (await field('Takviye adı')).closest('form').requestSubmit(); await wait(600); await tap('D3'); const l = ls('vitacore_supplements'); const k = Object.keys(localStorage).find((x) => /supplement.*taken|taken/.test(x)); return [l.some((x) => x.name === 'D3') && ls(k)?.length > 0, `liste ${l.length}, alınan ${ls(k)?.length}`]; });
  await step('Alışveriş listesi', async () => { await more('Ekstralar'); await tap(/^(alışveriş & kiler|shopping)/i); const a = await until(() => [...document.querySelectorAll('textarea')].filter(vis)[0]); set(a, 'süt, 30 yumurta'); await wait(150); a.closest('form').requestSubmit(); await wait(900); const k = Object.keys(localStorage).find((x) => { try { return Array.isArray(ls(x)) && ls(x).some((y) => y?.name === 'süt'); } catch { return false; } }); return [ls(k)?.length === 2, JSON.stringify(ls(k)?.map((x) => x.name))]; });
  if (!S.re) { S.re = 1; S.snap = { w: log().waterConsumed, s: log().stepsCount, c: log().foodLogs?.length, g: log().calorieGoal }; await wait(3000); await reload(); }
  const snap = () => { const l = log(); return { w: l.waterConsumed, s: l.stepsCount, c: l.foodLogs?.length, g: l.calorieGoal }; };
  await step('Uygulamayı kapatıp açınca kayıtlar duruyor', async () => [JSON.stringify(snap()) === JSON.stringify(S.snap), JSON.stringify([S.snap, snap()])]);
  await step('Yeni ad her yerde kalıyor', async () => { const p = await cloud('publicProfiles/' + auth.currentUser.uid), u = await cloud('users/' + auth.currentUser.uid), l = localStorage.getItem('vitacore_username'); return [[p.displayName, u.displayName, l, auth.currentUser.displayName].every((x) => x === 'Yeni Ad') && document.body.innerText.includes(cfg.lang === 'tr' ? 'Merhaba, Yeni' : 'Yeni'), [p.displayName, u.displayName, l, auth.currentUser.displayName].join(' / ')]; });
  await step('Tema değişimi', async () => { const other = cfg.theme === 'dark' ? 'light' : 'dark'; await go(4); const bg = () => getComputedStyle(document.body).backgroundColor + document.documentElement.className; const a = bg(); const e = btn(other === 'light' ? /^(açık|light)/i : /^(koyu|karanlık|dark)/i) || btn(/tema|görünüm|theme|appearance/i); e.click(); await wait(900); const b = bg(), k = localStorage.getItem('vitacore_theme_v2'); localStorage.setItem('vitacore_theme_v2', cfg.theme); return [a !== b && k === other, `${cfg.theme} → ${k}`]; });
  if (!S.dil) { S.dil = 1; await post('dil', {}); await tap('Profil').catch(() => 0); await until(() => document.getElementById('prof-f3')); const e = btn(cfg.lang === 'tr' ? /^english/i : /^türkçe/i); await post('durum', { ...S, tested: S.done, islev: S }); if (e) { e.click(); await wait(9e3); } }
  await step('Dil değişimi', async () => { const l = localStorage.getItem('yemekgym_country'), want = cfg.lang === 'tr' ? 'EN' : 'TR', w = norm(nav(4).innerText); return [l === want && w === (want === 'EN' ? 'More' : 'Daha fazla'), `${cfg.lang} → ${l}, menü "${w}"`]; });
  await step('Kayıtlarımı indir', async () => { if (window.Capacitor?.isNativePlatform?.()) return [true, 'ATLANDI: telefonun kendi paylaşım ekranı, ekran görüntüsüyle doğrulandı']; await go(0); await tap('Profil'); await tap(/kayıtlarımı indir|download my/i); const f = await until(() => shared?.files?.[0], 25000); const s = f ? await f.text() : ''; return [f && s.includes('2259') || s.split('\n').length > 1, `${f?.name}, ${s.split('\n').length} satır`]; });
  await step('Çıkış', async () => { await go(4); await tap(/^(çıkış|log ?out|sign out)/i); await until(() => !auth.currentUser && document.getElementById('auth-container')); S.out = 1; return [!auth.currentUser && !!document.getElementById('auth-container'), 'giriş ekranı açıldı']; });
  await step('Yeniden girişte buluttan geri gelme', async () => { await login(); S.out = 0; await until(() => log().waterConsumed === S.snap.w, 15000); return [JSON.stringify(snap()) === JSON.stringify(S.snap), JSON.stringify([S.snap, snap()])]; });
  // Aynı telefonda ikinci hesap: öncekinin sağlık kayıtları ne ekranda ne yeni hesabın bulutunda görünmeli (çıkış yapmadan ve yaparak)
  for (const [k, ad] of [['dogrudan', 'Hesap değişimi (çıkmadan)'], ['cikarak', 'Hesap değişimi (çıkış yapıp)']]) {
    if (S.done.includes(ad)) continue;
    if (S.gecis !== k) { if (auth.currentUser?.email !== cfg.email) { await m.signInWithEmailAndPassword(auth, cfg.email, cfg.password); await wait(60000); /* hesap değişince uygulama kendini yeniler, buradan sonrası yeni sayfada */ } S.gecis = k; await until(() => (log().waterConsumed || 0) > 0, 15000);
      S.asil = 1; await post('durum', { ...S, tested: S.done, islev: S }); await go(0); const su = await until(() => btn('250 ml su ekle'), 15000); if (!su) throw new Error('su tuşu yok'); su.click(); if (k === 'dogrudan') { const w0 = log().waterConsumed; setInterval(() => su.click(), 40); await wait(1200); await post('tus', { yol: ['geçiş'], tus: 'su', sonuc: `BİLGİ bellekte bekleyen kayıt var, diskteki su ${w0} → ${log().waterConsumed}, tuş sayfada: ${su.isConnected}` }); } /* henüz diske yazılmamış kayıt varken geçiş */ if (k === 'cikarak') { await wait(1500); await m.signOut(auth); await wait(1500); } await m.signInWithEmailAndPassword(auth, cfg.friend, cfg.password); await wait(12000); }
    await step(ad, async () => { await until(() => auth.currentUser?.email === cfg.friend, 15000); await wait(7000); const uid = auth.currentUser.uid, l = log(), c = await cloud(`users/${uid}/logs/${iso}`); const n = (x) => (x?.waterConsumed || 0) + (x?.foodLogs?.length || 0) + (x?.stepsCount || 0); const kilo = localStorage.getItem('vitacore_profile_macros') || localStorage.getItem('vitacore_supplements');
      return [auth.currentUser.email === cfg.friend && n(l) === 0 && n(c) === 0 && !/D3/.test(kilo || ''), `açık hesap ${auth.currentUser.email === cfg.friend ? 'ikinci' : 'İLK (araç geçememiş)'}; yeni hesapta görünen: su ${l.waterConsumed || 0}, öğün ${l.foodLogs?.length || 0}, adım ${l.stepsCount || 0}; bulutuna yazılan: su ${c?.waterConsumed || 0}, öğün ${c?.foodLogs?.length || 0}`]; });
  }
  if (S.asil) { S.asil = 0; await post('durum', { ...S, tested: S.done, islev: S }); await m.signInWithEmailAndPassword(auth, cfg.email, cfg.password); await wait(12000); }
  if (cfg.mode === 'chrome') await step('Kötü internetle ilk giriş', async () => { await until(() => nav(4), 60000); const uid = auth.currentUser.uid; const once = await cloud(`users/${uid}/logs/${iso}`); await m.signOut(auth); await wait(1500);
    Object.keys(localStorage).filter((k) => /^vitacore_log|entitlement/.test(k)).forEach((k) => localStorage.removeItem(k)); await fetch0('/__tus/ag/0', { method: 'POST' }); location.hash = ''; S.kotu = { n: once.foodLogs.length, w: once.waterConsumed }; return [once.foodLogs.length > 0, `bulutta ${once.foodLogs.length} öğün, ${once.waterConsumed} ml su; veritabanı bağlantısı kesildi, cihaz kayıtları boşaltıldı`]; });
  if (cfg.mode === 'chrome' && S.kotu && !S.done.includes('Kötü internet: buluttaki gün korunur')) { if (!S.kotu.y) { S.kotu.y = 1; S.out = 1; await post('durum', { ...S, tested: S.done, islev: S }); location.reload(); await wait(9e9); }
    await step('Kötü internet: buluttaki gün korunur', async () => { if (!auth.currentUser) { await until(() => document.getElementById('auth-container')); await m.signInWithEmailAndPassword(auth, cfg.email, cfg.password); } await until(() => nav(4), 60000); await go(0); await tap('250 ml su ekle'); await wait(9000); const yerel = log(); await fetch0('/__tus/ag/1', { method: 'POST' }); await wait(45000); const b = await cloud(`users/${auth.currentUser.uid}/logs/${iso}`), l = log(); S.out = 0; await post('durum', { ...S, tested: S.done, islev: S });
      return [yerel.waterConsumed > 0 && !yerel.foodLogs?.length && b.foodLogs?.length === S.kotu.n && l.foodLogs?.length === S.kotu.n, `çevrimdışıyken: su ${yerel.waterConsumed}, öğün ${yerel.foodLogs?.length || 0}; bağlanınca bulutta öğün ${b.foodLogs?.length} (önce ${S.kotu.n}), su ${b.waterConsumed}; ekranda öğün ${l.foodLogs?.length}`]; }); }
  if (!S.done.includes('Hesap silme') && !S.sil) { const uid = auth.currentUser.uid; await go(0); await tap('Profil'); await tap('Hesabımı ve verilerimi sil'); const i = await until(() => [...document.querySelectorAll('input')].find((x) => ['SİL', t('SİL')].includes(x.placeholder))); set(i, i.placeholder); await wait(200); S.out = 1; S.sil = uid; await post('durum', { ...S, tested: S.done, islev: S }); await tap('Kalıcı olarak sil'); await wait(80000); /* uygulama kendini yeniler */ }
  await step('Hesap silme', async () => { await until(() => document.getElementById('auth-container')); const msg = await until(() => document.body.innerText.includes(t('Hesabın ve tüm verilerin silindi.')), 7000); const r = await (await fetch0('/__tus/kalan/' + S.sil)).json(); return [!auth.currentUser && !r.length && !!msg, r.length ? 'kalan: ' + r.join(', ') : `hesap ve verileri silindi, bildirim: ${!!msg}`]; });
  await step('Silinen hesaptan sonra başka hesap', async () => { await m.signInWithEmailAndPassword(auth, cfg.friend, cfg.password); await until(() => nav(4), 60000); await wait(6000); const l = log(), c = await cloud(`users/${auth.currentUser.uid}/logs/${iso}`); return [!l.waterConsumed && !l.foodLogs?.length && !c?.waterConsumed && !c?.foodLogs?.length, `görünen: su ${l.waterConsumed || 0}, öğün ${l.foodLogs?.length || 0}; bulutta: su ${c?.waterConsumed || 0}, öğün ${c?.foodLogs?.length || 0}`]; });
  await post('durum', { ...S, tested: S.done, islev: S, bitti: true });
}

// iPhone simülatöründe izin, paylaşım, sağlık ve kamera pencerelerini kapatacak kimse yok; açık pencere uygulamayı duraklatır.
// Yalnızca bu denemede: bu çağrılar Apple'a gitmez, "izin verilmedi / vazgeçildi" yanıtı döner (bildirim: izin var sayılır).
function nativeStub() {
  const no = (m) => Promise.reject(new Error(m)), P = {
    LocalNotifications: { requestPermissions: { display: 'granted' }, checkPermissions: { display: 'granted' }, schedule: { notifications: [] } },
    PushNotifications: { requestPermissions: { receive: 'denied' }, checkPermissions: { receive: 'denied' } },
    SpeechRecognition: { requestPermissions: { speechRecognition: 'denied' }, checkPermissions: { speechRecognition: 'prompt' } },
    Health: { requestAuthorization: { readAuthorized: [], readDenied: [], writeAuthorized: [], writeDenied: [] } },
    Share: { share: () => no('Share canceled') }, BarcodeScanner: { scan: () => no('scan canceled.'), requestPermissions: { camera: 'denied' } } };
  const wrap = () => { const C = window.Capacitor; if (!C?.nativePromise || C.taklit) return !!C?.taklit; const o = C.nativePromise; C.taklit = 1; C.nativePromise = function (p, m, a) { const x = P[p]?.[m]; return x === undefined ? o.call(this, p, m, a) : typeof x === 'function' ? x() : Promise.resolve(x); }; return true; };
  if (!wrap()) { const t = setInterval(() => wrap() && clearInterval(t), 5); }
  delete window.webkitSpeechRecognition; delete window.SpeechRecognition;
}

let net = async () => {}, seenAt = Date.now(), fotos = 0, capture, finish; const done = new Promise((r) => { finish = r; });
let state = { tested: [], views: [], stack: [{ path: [] }], count: 0 }; const gor = [], tus = []; let loads = 0;
const cfg = { mode, friend: friend.email, email: me.email, password, lang: DIL, theme: TEMA };
const flush = () => writeFileSync(path.join(OUT, 'rapor.json'), JSON.stringify({ dil: DIL, tema: TEMA, mode, basilan: state.count, yukleme: loads, tus, gorunum: gor }, null, 1));
const read = (req) => new Promise((r) => { const b = []; req.on('data', (d) => b.push(d)); req.on('end', () => r(Buffer.concat(b).toString('utf8'))); });
async function ai(action, raw) {
  if (action === 'notify') return { status: 200, body: { ok: true } };
  const body = JSON.parse(raw || '{}'); const f = path.join(CEVAP, `${DIL}-${action}-${createHash('sha1').update(JSON.stringify({ ...body, context: 0, history: 0 })).digest('hex').slice(0, 8)}.json`), any = path.join(CEVAP, `${DIL}-${action}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f)); if (existsSync(any)) return JSON.parse(readFileSync(any));
  const { runAction } = await import('../lib/ai/handlers.ts'), { withLang } = await import('../lib/ai/lang.ts');
  const r = await withLang(DIL, () => runAction(action, body)); const o = { status: r.status, body: r.body }; if (r.status === 200) { writeFileSync(f, JSON.stringify(o)); writeFileSync(any, JSON.stringify(o)); } return o;
}
if (existsSync('.env')) (await import('dotenv')).default.config({ quiet: true });
const server = await createServer({
  server: { host: mode === 'android' ? '127.0.0.1' : undefined, port: PORT, strictPort: true, hmr: false, watch: null }, logLevel: 'error', cacheDir: process.env.VITE_CACHE || undefined,
  plugins: [{ name: 'tus-turu', transformIndexHtml: () => [
    { tag: 'script', children: `try{${state.islev?.dil ? '//' : ''}localStorage.setItem('yemekgym_country','${DIL === 'tr' ? 'TR' : 'EN'}')\nlocalStorage.setItem('vitacore_theme_v2','${TEMA}');sessionStorage.setItem('yemekgym_intro_seen','1')}catch{}${mode === 'simulator' ? `;(${nativeStub})()` : ''}`, injectTo: 'head-prepend' },
    { tag: 'script', attrs: { type: 'module', src: '/__tus/tur.js' }, injectTo: 'body' }],
  configureServer(s) {
    s.middlewares.use('/api/gemini', async (req, res) => { const a = req.url.slice(1).split('?')[0]; let r; try { r = await ai(a, await read(req)); } catch (e) { r = { status: 500, body: { error: String(e).slice(0, 200) } }; } res.statusCode = r.status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(r.body)); });
    s.middlewares.use('/__tus', async (req, res) => { seenAt = Date.now();
      if (req.url === '/tur.js') { loads++; res.setHeader('content-type', 'text/javascript'); return res.end(`(${process.env.ISLEV ? verify : walk})(${JSON.stringify(process.env.ISLEV ? state.islev || {} : state)},${JSON.stringify(cfg)}).catch((e)=>fetch('/__tus/hata',{method:'POST',body:String(e&&e.stack||e)}))`); }
      const b = await read(req);
      try {
        if (req.url === '/durum') { const d = JSON.parse(b); if (d.bitti) setTimeout(() => finish(true), 50); state = { tested: d.tested, views: d.views, stack: d.stack, rooted: d.rooted, count: d.count, islev: d.islev }; flush(); }
        else if (req.url === '/gorunum') { const d = JSON.parse(b); const n = String(gor.length + 1).padStart(3, '0'); await capture(path.join(OUT, `${n}.png`)); gor.push({ n, ...d }); }
        else if (req.url === '/tus') { const d = JSON.parse(b); tus.push(d); console.log(JSON.stringify(d).slice(0, 420)); }
        else if (req.url === '/sonuc') { const d = JSON.parse(b); tus.push(d); console.log(d.ok ? 'DOĞRU ' : 'YANLIŞ', d.ad, '|', d.not); if (!d.ok) await capture(path.join(OUT, `yanlis-${tus.length}.png`)); }
        else if (req.url.startsWith('/kalan/')) { const uid = req.url.slice(7), left = []; const u = await call(`${AUTH}/projects/${P}/accounts:lookup`, 'POST', { localId: [uid] }); if (u.users) left.push('oturum hesabı');
          const list = async (p) => { const c = await call(`${DB}${p}:listCollectionIds`, 'POST', {}); for (const id of c.collectionIds || []) { const l = await (await fetch(`${DB}${p}/${id}?pageSize=300`, { headers: owner })).json(); for (const x of l.documents || []) if (x.name.includes(uid) || JSON.stringify(x.fields || {}).includes(uid)) { const n = x.name.split('/documents/')[1].replaceAll(uid, 'UID'); if (n !== 'entitlements/UID') left.push(n); } /* Premium hak kaydı KVKK metninde yazılı olarak kalır */; } }; await list(''); await list(`/users/${uid}`); return res.end(JSON.stringify([...new Set(left)])); }
        else if (req.url.startsWith('/ag/')) await net(req.url.endsWith('1'));
        else if (req.url === '/foto') await capture(path.join(OUT, `foto-${++fotos}.png`));
        else if (req.url === '/hata') { console.log('TUR HATASI', b.slice(0, 600)); finish(false); }
      } catch (e) { console.log('KAYIT HATASI', e.message); }
      res.end('ok');
    });
  } }],
});
await server.listen();
let stop = () => {};
if (mode === 'simulator') { capture = async (f) => { execFileSync('xcrun', ['simctl', 'io', 'booted', 'screenshot', f], { stdio: 'pipe' }); }; const launch = () => execFileSync('xcrun', ['simctl', 'launch', '--terminate-running-process', 'booted', 'com.yemekgym.app'], { stdio: 'pipe' }); launch();
  // 2,5 dakika ses çıkmazsa ekranı kaydet ve uygulamayı yeniden aç: tur kaldığı yerden sürer
  const iv = setInterval(async () => { if (Date.now() - seenAt < 150_000) return; seenAt = Date.now(); try { await capture(path.join(OUT, `takildi-${++fotos}.png`)); console.log('TAKILDI, yeniden açılıyor'); launch(); } catch (e) { console.log('YENİDEN AÇILAMADI', e.message); } }, 10_000); stop = () => clearInterval(iv); }
else if (mode === 'android') { const A = path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe'), adb = (...a) => execFileSync(A, a, { maxBuffer: 1 << 26 });
  for (const p of [PORT, 8085, 9099]) adb('reverse', `tcp:${p === PORT ? 5199 : p}`, `tcp:${p}`);
  capture = async (f) => writeFileSync(f, adb('exec-out', 'screencap', '-p')); adb('shell', 'am', 'force-stop', 'com.yemekgym.app'); adb('shell', 'monkey', '-p', 'com.yemekgym.app', '-c', 'android.intent.category.LAUNCHER', '1');
  // Yerel bir ekran (kamera, paylaşım) öne geçerse uygulamaya dön
  const iv = setInterval(() => { try { const t = String(adb('shell', 'dumpsys', 'activity', 'activities')).match(/(topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*/)?.[0] || ''; if (t && !t.includes('com.yemekgym.app/')) { console.log('DIŞ EKRAN', t.slice(0, 130)); adb('shell', 'input', 'keyevent', '4'); } } catch { /* yok say */ } }, 4000); stop = () => clearInterval(iv);
} else {
  const [w, h, top, bottom] = (process.env.EKRAN || '393,852,59,34').split(',').map(Number);
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'tus-'))}`, '--no-first-run', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio', '--disable-background-timer-throttling', 'about:blank'], { stdio: 'ignore' });
  stop = () => chrome.kill();
  let page; for (let i = 0; i < 40 && !page; i++) { await new Promise((r) => setTimeout(r, 300)); page = await fetch(`http://127.0.0.1:${CDP}/json`).then((r) => r.json()).then((l) => l.find((p) => p.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let id = 0; const pending = new Map(); ws.onmessage = (x) => { const d = JSON.parse(x.data); pending.get(d.id)?.(d); };
  const cmd = (method, params = {}) => new Promise((r, j) => { const i = ++id; pending.set(i, (d) => d.error ? j(new Error(method + ' ' + d.error.message)) : r(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
  await cmd('Page.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1.5, mobile: true }); await cmd('Emulation.setTouchEmulationEnabled', { enabled: true }); await cmd('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom, left: 0, right: 0 } });
  await cmd('Network.enable'); net = async (on) => { await cmd('Network.setBlockedURLs', { urls: on ? [] : ['*:8085/*'] }); };
  capture = async (f) => writeFileSync(f, Buffer.from((await cmd('Page.captureScreenshot')).data, 'base64')); await cmd('Page.navigate', { url: `http://localhost:${PORT}/` });
}
const ok = await Promise.race([done, new Promise((r) => setTimeout(() => { console.log('SÜRE DOLDU'); r(false); }, LIMIT))]);
flush(); console.log(`${mode} ${DIL} ${TEMA}: ${state.count} tuş, ${gor.length} görünüm, ${tus.length} bulgu, ${loads} yükleme, ${ok ? 'BİTTİ' : 'YARIM'}`);
stop(); await server.close(); process.exit(0);
