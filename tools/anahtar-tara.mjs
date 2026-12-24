// Gizli anahtar taraması: commit'ten önce (.githooks/pre-commit) ve GitHub'daki testlerde çalışır.
// Depo herkese açık: GitHub'a giden anahtar silinse de geçmişte kalır, bu yüzden gitmeden durdurulur.
//   node tools/anahtar-tara.mjs          → commit'e hazırlanan dosyalar
//   node tools/anahtar-tara.mjs --hepsi  → depodaki tüm dosyalar
// Bulunan anahtarın kendisi yazılmaz, yalnızca dosyası, satırı ve türü.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RULES = [
  ['Google API anahtarı', /AIza[0-9A-Za-z_-]{35}/g],
  ['Groq anahtarı', /gsk_[0-9A-Za-z]{40,}/g],
  ['OpenAI/Anthropic/OpenRouter anahtarı', /\bsk-[0-9A-Za-z_-]{30,}/g],
  ['GitHub belirteci', /\b(gh[pousr]_[0-9A-Za-z]{36}|github_pat_[0-9A-Za-z_]{50,})/g],
  ['AWS anahtarı', /\bAKIA[0-9A-Z]{16}\b/g],
  ['Google OAuth gizli anahtarı', /GOCSPX-[0-9A-Za-z_-]{20,}/g],
  ['Özel anahtar', /-----BEGIN [A-Z ]*PRIVATE KEY-----\s*(\\n)?[A-Za-z0-9+/]{20}/g],
];
const FILES = /(^|\/)(\.env(\..+)?|keystore\.properties|.+\.(jks|keystore|p8|p12|pem)|settings\.local\.json|serviceAccount.*\.json)$/i;

/** allowed: herkese açık olması gereken Firebase web anahtarı (uygulamanın içinde zaten var) */
export function scan(name, text, allowed = new Set()) {
  const out = [];
  if (FILES.test(name) && !/\.env\.example$/.test(name)) out.push(`${name}: bu dosya depoya girmemeli`);
  for (const [kind, re] of RULES) for (const m of text.matchAll(re)) {
    if (!allowed.has(m[0])) out.push(`${name}:${text.slice(0, m.index).split('\n').length} ${kind}`);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
  const all = process.argv.includes('--hepsi');
  const names = git(...(all ? ['ls-files', '-z'] : ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'])).split('\0').filter(Boolean);
  const allowed = new Set(['src/firebase.ts', 'android/app/google-services.json'].flatMap((f) => { try { return readFileSync(f, 'utf8').match(/AIza[0-9A-Za-z_-]{35}/g) ?? []; } catch { return []; } }));
  const found = names.flatMap((n) => scan(n, all ? readFileSync(n, 'latin1') : git('show', `:${n}`), allowed));
  if (found.length) {
    console.error(`DURDURULDU: gizli anahtar olabilir\n  ${found.join('\n  ')}\nAnahtarı koddan çıkar (.env ya da Vercel ayarları). Daha önce gönderdiysen iptal edip yenisini üret.`);
    process.exit(1);
  }
}
