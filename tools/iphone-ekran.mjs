// iPhone ekran turu: uygulamayı test hesabıyla açar, ekranları gezer, görüntü alır.
// Canlı veriye dokunmaz: yalnızca yerel Firebase emülatörü ve rastgele test hesapları.
//   chrome    → bu bilgisayarda, iPhone ölçüsü ve çentik boşluğuyla (düzen denetimi; Safari'nin kendisi değildir)
//   pencere   → aynı görünüm, ekranda gezilebilir pencere olarak açılır (kapatınca biter)
//   simulator → Mac'te gerçek iPhone simülatöründe (.github/workflows/iphone-ekran.yml)
// Kullanım: npx firebase-tools emulators:exec --only firestore,auth --project yemekgym-48c92 "node tools/iphone-ekran.mjs chrome KLASÖR"
import { createServer } from 'vite';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [mode = 'chrome', OUT = 'iphone-ekran'] = process.argv.slice(2);
const P = 'yemekgym-48c92', PORT = +(process.env.PORT || 5199), CDP = +(process.env.CDP || 9456);
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const DB = `http://127.0.0.1:8085/v1/projects/${P}/databases/(default)/documents`;
const owner = { 'content-type': 'application/json', authorization: 'Bearer owner' }; // yalnızca emülatörde geçerli
mkdirSync(OUT, { recursive: true });

const call = async (url, method, body, headers = owner) => {
  const r = await fetch(url, { method, headers, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${url} ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
};
const val = (v) => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? { integerValue: String(v) } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
const version = readFileSync('src/utils/account.ts', 'utf8').match(/CONSENT_VERSION = '([^']+)'/)[1];
const password = randomBytes(12).toString('hex');
async function user(consent) {
  const email = `test${randomBytes(4).toString('hex')}@ornek.test`, displayName = 'Deneme Hesabı';
  const u = await call(`${AUTH}/accounts:signUp?key=x`, 'POST', { email, password, displayName, returnSecureToken: true }, { 'content-type': 'application/json' });
  await call(`${AUTH}/projects/${P}/accounts:update`, 'POST', { localId: u.localId, emailVerified: true });
  await call(`${DB}/users/${u.localId}`, 'PATCH', { fields: val({ uid: u.localId, email, displayName, onboardingDone: true,
    ...(consent ? { kvkkConsent: { version, at: new Date().toISOString(), health: true, transfer: true } } : {}) }).mapValue.fields });
  return email;
}
const accounts = { onaysiz: await user(false), onayli: await user(true) };

/** Sayfanın içinde çalışır */
async function tour(accounts, password, skipConsent, browse, short) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms = 150000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await wait(250); } return null; };
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(probe);
  const shot = async (ad) => {
    await wait(900);
    const c = getComputedStyle(probe), top = parseFloat(c.paddingTop), bottom = innerHeight - parseFloat(c.paddingBottom), W = document.documentElement.clientWidth;
    // Çentiğin ya da alt çizginin altında kalan düğme/yazı alanı
    const hidden = [...document.querySelectorAll('button,a[href],input,select,textarea,h1,h2')].filter((e) => {
      if (!seen(e)) return false;
      const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (!(y < top || y > bottom) || y < 0 || y > innerHeight) return false;
      let fixed = false; for (let p = e; p; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) fixed = true;
      const hit = document.elementFromPoint(x, y);
      return fixed && hit && (e.contains(hit) || hit.contains(e));
    }).map((e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40));
    // Sağdan kesilen düğme/alan (yana kaydırılan şeritler hariç)
    const cut = [...document.querySelectorAll('button,input,select,textarea')].filter((e) => {
      if (!seen(e) || e.getBoundingClientRect().right <= W + 1) return false;
      for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1 && p.clientWidth <= W) return false;
      return true;
    }).map((e) => (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.tagName).trim().slice(0, 40));
    const small = [...document.querySelectorAll('input,select,textarea')].filter((e) => seen(e) && !/checkbox|radio|range|file/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16).length;
    await fetch('/__ekran/cek', { method: 'POST', body: JSON.stringify({ ad, bosluk: [c.paddingTop, c.paddingBottom], ekran: [innerWidth, innerHeight], zoom: visualViewport.scale, tasma: Math.max(0, document.documentElement.scrollWidth - W), altta_kalan: hidden, sagdan_kesik: cut, kucuk_alan: small }) });
  };
  const fbName = await until(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => /deps\/firebase_auth/.test(n)));
  const m = await import(fbName), { auth } = await import('/src/firebase.ts');
  const nav = () => [...document.querySelectorAll('.yg-bottom-nav button')];
  const more = async () => { nav().at(-1).click(); await wait(700); };
  await auth.authStateReady();
  if (browse) { if (!auth.currentUser) await m.signInWithEmailAndPassword(auth, accounts.onayli, password);
    for (let i = 0; i < 6; i++) { // widget'tan eklenen su günlüğe geçti mi (bugünün kaydı)
      await wait(3000); const d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      await fetch('/__ekran/su', { method: 'POST', body: `${k} ${JSON.parse(localStorage.getItem(`vitacore_log_${k}`) || '{}').waterConsumed}` });
    }
    return;
  }
  // Hesaptan çıkınca uygulama sayfayı yeniler; tur kaldığı yerden sürer (skipConsent)
  if (!skipConsent) {
    await until(() => document.querySelector('#auth-card')); await wait(3500);
    await shot('01-giris');
    await m.signInWithEmailAndPassword(auth, accounts.onaysiz, password);
    await until(() => /Verilerin hakkında/.test(document.body.innerText)); await shot('02-onay');
    await m.signOut(auth); await wait(3000); location.reload(); return;
  }
  if (auth.currentUser?.email !== accounts.onayli) {
    if (auth.currentUser) await m.signOut(auth);
    await m.signInWithEmailAndPassword(auth, accounts.onayli, password);
  }
  await until(() => nav().length === 5);
  const skip = await until(() => [...document.querySelectorAll('button')].find((b) => /Şimdilik geç/.test(b.textContent)), 12000);
  if (skip) { await shot('02b-tanisma'); skip.click(); await wait(1500); }
  if (document.querySelector('.fixed.inset-0 .rounded-t-\\[32px\\]')) throw new Error('tanışma penceresi kapanmadı');
  for (const [i, ad] of (short ? ['03-ozet'] : ['03-ozet', '04-program', '05-koc', '06-antrenman']).entries()) { nav()[i].click(); await wait(i === 3 ? 3000 : 1200); window.scrollTo(0, 0); await until(() => !document.querySelector('main .animate-spin'), 90000); await shot(ad); }
  if (short) { await fetch('/__ekran/bitti', { method: 'POST' }); return; }
  nav()[0].click(); await wait(800); window.scrollTo(0, 500); await shot('07-ozet-kaydirilmis');
  await more(); await shot('08-menu');
  const sheet = () => [...document.querySelectorAll('.fixed.rounded-\\[28px\\] button')].filter(seen);
  const count = sheet().length;
  for (let i = 0; i < count; i++) {
    if (!sheet().length) await more();
    const b = sheet()[i], t = (b?.innerText || '').trim();
    if (!t || /çıkış|log out/i.test(t)) continue; // yazısız düğme: tema anahtarı
    b.click(); await wait(1800); window.scrollTo(0, 0);
    await shot(`09-${i}-${t.split('\n')[0].normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '').slice(0, 16) || 'ekran'}`);
  }
  // Koyu temada ana ekranlar
  [...document.querySelectorAll('.fixed.inset-0 button')].find((b) => /^(İptal|Vazgeç|Kapat)/.test(b.textContent.trim()))?.click();
  await wait(800); if (!sheet().length) await more();
  sheet().find((b) => !b.innerText.trim())?.click(); await wait(1500);
  await shot('10-menu-koyu');
  for (const [i, ad] of ['11-ozet-koyu', '12-program-koyu', '13-koc-koyu', '14-antrenman-koyu'].entries()) { nav()[i].click(); await wait(i === 3 ? 3000 : 1200); window.scrollTo(0, 0); await shot(ad); }
  await fetch('/__ekran/bitti', { method: 'POST' });
}

let capture, finish, toured = false;
const done = new Promise((r) => { finish = r; });
const report = [];
const server = await createServer({
  server: { port: PORT, strictPort: true, hmr: false },
  plugins: [{
    name: 'iphone-ekran',
    transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: '/__ekran/tur.js' }, injectTo: 'body' }],
    configureServer(s) {
      s.middlewares.use('/__ekran', (req, res) => {
        if (req.url === '/tur.js') {
          res.setHeader('content-type', 'text/javascript');
          return res.end(`(${tour})(${JSON.stringify(accounts)},${JSON.stringify(password)},${report.some((x) => x.ad === '02-onay')},${mode === 'pencere' || toured},${process.env.KISA === '1'}).catch((e)=>fetch('/__ekran/hata',{method:'POST',body:String(e&&e.stack||e)}))`);
        }
        let body = ''; req.on('data', (d) => { body += d; }); req.on('end', async () => {
          try {
            if (req.url === '/cek') { const r = JSON.parse(body); r.ad = r.ad.replace(/[^\w-]/g, ''); await capture(path.join(OUT, `${r.ad}.png`)); report.push(r); console.log(JSON.stringify(r)); }
            else if (req.url === '/hata') { console.log('TUR HATASI', body.slice(0, 600)); finish(false); }
            else if (req.url === '/su') { if (toured) console.log('GÜNLÜKTEKİ SU', body.slice(0, 60)); }
            else if (req.url === '/bitti') finish(true);
          } catch (e) { console.log('GÖRÜNTÜ HATASI', e.message); }
          res.end('ok');
        });
      });
    },
  }],
});
process.env.VITE_USE_EMULATORS === '1' || (console.log('VITE_USE_EMULATORS=1 gerekli'), process.exit(1)); // canlı Firebase'e bağlanmasın
await server.listen();
const url = `http://localhost:${PORT}/`;

let stop = () => {};
if (mode === 'simulator') {
  capture = async (f) => { execFileSync('xcrun', ['simctl', 'io', 'booted', 'screenshot', f]); };
  execFileSync('xcrun', ['simctl', 'launch', 'booted', 'com.yemekgym.app']);
} else {
  const [w, h, top, bottom] = (process.env.EKRAN || '393,852,59,34').split(',').map(Number);
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    [...(mode === 'pencere' ? [`--window-size=${w + 40},${h + 100}`] : ['--headless=new']), `--remote-debugging-port=${CDP}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'iphone-'))}`, '--no-first-run', '--lang=tr', 'about:blank'], { stdio: 'ignore' });
  stop = () => chrome.kill();
  if (mode === 'pencere') chrome.on('exit', () => finish(true));
  let page; for (let i = 0; i < 40 && !page; i++) { await new Promise((r) => setTimeout(r, 300)); page = await fetch(`http://127.0.0.1:${CDP}/json`).then((r) => r.json()).then((l) => l.find((p) => p.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); };
  const cmd = (method, params = {}) => new Promise((r, j) => { const i = ++id; pending.set(i, (d) => d.error ? j(new Error(method + ' ' + d.error.message)) : r(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
  await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await cmd('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cmd('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom, left: 0, right: 0 } });
  await cmd('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
  capture = async (f) => writeFileSync(f, Buffer.from((await cmd('Page.captureScreenshot')).data, 'base64'));
  if (mode === 'pencere') await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded',()=>{ if(top!==self) return; const d=document.createElement('div'); d.setAttribute('aria-hidden','true'); d.style.cssText='position:fixed;inset:0;z-index:99999;pointer-events:none'; d.innerHTML='<div style="position:absolute;top:11px;left:50%;width:124px;height:36px;margin-left:-62px;border-radius:20px;background:#000"></div><div style="position:absolute;bottom:8px;left:50%;width:138px;height:5px;margin-left:-69px;border-radius:3px;background:#888"></div>'; document.documentElement.append(d); })` });
  // Yalnızca iPhone'da geçerli stiller (index.css'teki @supports bloğu) Chrome'da da görünsün
  const iosCss = readFileSync('src/index.css', 'utf8').match(/@supports \(-webkit-touch-callout: none\) \{([\s\S]*?)\n\}/)[1];
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded',()=>{ const s=document.createElement('style'); s.textContent=${JSON.stringify(iosCss)}; document.head.append(s); })` });
  await cmd('Page.navigate', { url });
}
const ok = mode === 'pencere' ? await done : await Promise.race([done, new Promise((r) => setTimeout(() => { console.log('ZAMAN AŞIMI'); r(false); }, mode === 'simulator' ? 1_200_000 : 300_000))]);
if (mode === 'simulator' && ok) {
  // Widget: uygulamanın yazdığı ortak veriyle çizilir, "+ Su" bir kez çalışır; uygulama yeniden açılınca su günlüğe geçmeli
  toured = true;
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const app = (...args) => execFileSync('xcrun', ['simctl', ...args], { stdio: 'pipe' });
  try {
    await pause(2000);
    app('launch', '--terminate-running-process', 'booted', 'com.yemekgym.app', '--widget-onizleme'); await pause(9000);
    await capture(path.join(OUT, '20-widget.png'));
    app('launch', '--terminate-running-process', 'booted', 'com.yemekgym.app');
    for (const s of [1, 2, 3, 4, 5, 6]) { await pause(3000); await capture(path.join(OUT, `21-widget-suyu-${s}.png`)); }
    // Alt menü vurgusu her açılışta yerine oturmalı (animasyon paketi geç inince takılıyordu)
    for (const s of [1, 2, 3]) { app('launch', '--terminate-running-process', 'booted', 'com.yemekgym.app'); await pause(16000); await capture(path.join(OUT, `22-acilis-${s}.png`)); }
  } catch (e) { console.log('WIDGET HATASI', String(e.stderr || e.message).slice(0, 500)); }
}
if (mode === 'simulator' && !ok) await capture(path.join(OUT, '99-hata.png')).catch(() => {});
writeFileSync(path.join(OUT, 'rapor.json'), JSON.stringify(report, null, 1));
stop(); await server.close();
process.exit(ok ? 0 : 1);
