// Linkten tarif aktarma: sayfayı güvenli biçimde indirir, tarif sitelerinin yayımladığı
// schema.org/Recipe verisini (JSON-LD) okur; yoksa sayfa metnini döndürür.
// Saf yardımcılar tests/recipeImport.test.ts ile denenir; ağ erişimi yalnızca fetchRecipePage'de.
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import zlib from 'node:zlib';

export interface LdRecipe { name: string; servings: number | null; ingredients: string[] }

export class ImportError extends Error {}

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const BLOCKED = 'Bu bağlantı aktarılamaz.';

/** Yerel, özel, ayrılmış ya da bulut üst veri adresleri (sunucunun iç ağına istek atılmasın). */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    // IPv4'e eşlenmiş adresler: ::ffff:127.0.0.1 ya da URL'nin yazdığı onaltılık biçim ::ffff:7f00:1
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    const hex = x.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hex) {
      const hi = parseInt(hex[1], 16), lo = parseInt(hex[2], 16);
      return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    // :: ile başlayanlar (eski IPv4 uyumlu biçim dahil), yerel, link-local, çoklu yayın, NAT64 ve 6to4 tünelleri
    return x.startsWith('::') || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || x.startsWith('ff') ||
      x.startsWith('64:ff9b') || x.startsWith('2002:') || x.startsWith('2001:db8');
  }
  return true;
}

/** Yalnızca standart portta http(s); kullanıcı adı/şifre içeren ve IP ile yazılmış özel adresler reddedilir. */
export function checkUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new ImportError('Geçerli bir bağlantı yapıştır (https:// ile başlayan).'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ImportError('Yalnızca web sayfası bağlantıları aktarılabilir.');
  if (u.username || u.password) throw new ImportError(BLOCKED);
  if (u.port && u.port !== '80' && u.port !== '443') throw new ImportError(BLOCKED);
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const ip = isIP(host) > 0;
  // IP ile yazılmış adreslerde bağlantı anında DNS çözülmez: burada denetlenir
  if (ip ? isPrivateAddress(host) : !host.includes('.')
      || /(^|\.)localhost$/i.test(host) || /^localhost\./i.test(host)
      || /\.(local|localdomain|internal|intranet|lan|home|corp|test|example|invalid)$/i.test(host)) {
    throw new ImportError(BLOCKED);
  }
  return u;
}

/**
 * Bağlantı kurulurken çağrılan DNS çözümleyici: çözülen adreslerden biri bile özelse bağlantı kurulmaz.
 * Denetim bağlanılan adresin kendisinde yapıldığı için "önce genel, sonra iç adres" (DNS rebinding) hilesi işlemez.
 */
function guardedLookup(hostname: string, options: any, callback: (...args: any[]) => void) {
  dnsLookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return callback(err);
    const list = addrs as unknown as LookupAddress[];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) return callback(new ImportError(BLOCKED));
    if (options?.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

interface RawResponse { status: number; location?: string; type: string; body: Buffer }

function decodeBody(res: http.IncomingMessage): NodeJS.ReadableStream {
  const enc = String(res.headers['content-encoding'] || '').toLowerCase();
  if (enc === 'gzip' || enc === 'x-gzip') return res.pipe(zlib.createGunzip());
  if (enc === 'deflate') return res.pipe(zlib.createInflate());
  if (enc === 'br') return res.pipe(zlib.createBrotliDecompress());
  return res;
}

/** Tek bir GET (yönlendirme izlenmez). Gövde en fazla MAX_BYTES; toplam süre 8 sn. */
function getOnce(url: URL): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(url, {
      method: 'GET',
      lookup: guardedLookup as any,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; YemekGymRecipeImport/1.0)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Encoding': 'gzip, deflate, br',
      },
    });
    const timer = setTimeout(() => req.destroy(new ImportError('Site çok geç yanıt verdi. Biraz sonra tekrar dene.')), 8000);
    req.on('error', (e) => { clearTimeout(timer); reject(e instanceof ImportError ? e : new ImportError('Siteye ulaşılamadı. Bağlantıyı kontrol et.')); });
    req.on('response', (res) => {
      const status = res.statusCode ?? 0;
      const type = String(res.headers['content-type'] || '');
      if (status >= 300 && status < 400) {
        clearTimeout(timer); res.resume();
        return resolve({ status, location: res.headers.location, type, body: Buffer.alloc(0) });
      }
      if (Number(res.headers['content-length'] || 0) > MAX_BYTES) {
        clearTimeout(timer); req.destroy();
        return reject(new ImportError('Sayfa çok büyük.'));
      }
      const chunks: Buffer[] = [];
      let size = 0, done = false;
      const finish = () => { if (done) return; done = true; clearTimeout(timer); resolve({ status, type, body: Buffer.concat(chunks) }); };
      const stream = decodeBody(res);
      stream.on('data', (c: Buffer) => {
        if (done) return;
        size += c.length;
        if (size > MAX_BYTES) { chunks.push(c.subarray(0, c.length - (size - MAX_BYTES))); finish(); req.destroy(); return; }
        chunks.push(c);
      });
      stream.on('end', finish);
      stream.on('error', () => { if (!done) { done = true; clearTimeout(timer); reject(new ImportError('Sayfa okunamadı.')); } });
    });
    req.end();
  });
}

/** Content-Type'taki karakter kümesi (Türkçe sitelerde windows-1254 olabilir); bilinmiyorsa utf-8 */
function decodeText(body: Buffer, type: string): string {
  const cs = (type.match(/charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8').toLowerCase();
  try { return new TextDecoder(cs).decode(body); } catch { return new TextDecoder('utf-8').decode(body); }
}

/** Sayfanın HTML'i (en fazla 2 MB, 8 sn). Yönlendirmelerin her adımı yeniden denetlenir. */
export async function fetchRecipePage(raw: string): Promise<{ html: string; host: string }> {
  let url = checkUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await getOnce(url);
    if (res.status >= 300 && res.status < 400) {
      if (!res.location) throw new ImportError('Sayfa açılamadı. Bağlantının herkese açık olduğundan emin ol.');
      url = checkUrl(new URL(res.location, url).toString());
      continue;
    }
    if (res.status < 200 || res.status >= 300) throw new ImportError('Sayfa açılamadı. Bağlantının herkese açık olduğundan emin ol.');
    if (!/html/i.test(res.type)) throw new ImportError('Bu bağlantı bir web sayfası değil.');
    return { html: decodeText(res.body, res.type), host: url.hostname.replace(/^www\./, '') };
  }
  throw new ImportError('Sayfa çok fazla yönlendirme yaptı.');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾' };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const clean = (s: unknown, max = 200): string =>
  typeof s === 'string' ? decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** "4 kişilik", "6 servings", ["4", "4 porsiyon"] → 4; okunamazsa null */
export function parseYield(v: unknown): number | null {
  const first = Array.isArray(v) ? v.find((x) => typeof x === 'number' || (typeof x === 'string' && /\d/.test(x))) : v;
  const n = typeof first === 'number' ? first : Number(String(first ?? '').match(/\d+/)?.[0]);
  return Number.isFinite(n) && n >= 1 && n <= 50 ? Math.round(n) : null;
}

const isRecipeType = (t: unknown) => (Array.isArray(t) ? t : [t]).some((x) => typeof x === 'string' && /(^|[/:])Recipe$/i.test(x));

function findRecipe(node: unknown, depth = 0): any | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; }
    return null;
  }
  const o = node as Record<string, unknown>;
  if (isRecipeType(o['@type'])) return o;
  for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const r = findRecipe(o[k], depth + 1);
    if (r) return r;
  }
  return null;
}

/** Sayfa içi işaretlerle (microdata: itemprop="recipeIngredient") yayımlanan tarif; yoksa null */
function extractRecipeMicrodata(html: string): LdRecipe | null {
  const ingredients: string[] = [];
  const re = /<(\w+)\b[^>]*\bitemprop\s*=\s*["'](?:recipeIngredient|ingredients)["'][^>]*>([\s\S]*?)<\/\1\s*>|<meta\b[^>]*\bitemprop\s*=\s*["'](?:recipeIngredient|ingredients)["'][^>]*\bcontent\s*=\s*["']([^"']*)["']/gi;
  for (const m of html.matchAll(re)) {
    const line = clean(m[2] ?? m[3] ?? '', 160);
    if (line && !ingredients.includes(line)) ingredients.push(line);
    if (ingredients.length >= 40) break;
  }
  if (!ingredients.length) return null;
  const yieldM = html.match(/\bitemprop\s*=\s*["']recipeYield["'][^>]*?(?:\bcontent\s*=\s*["']([^"']+)["'][^>]*>|>([^<]{1,60})<)/i);
  const name = clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '', 80)
    || clean(html.match(/<meta\b[^>]*property\s*=\s*["']og:title["'][^>]*content\s*=\s*["']([^"']*)["']/i)?.[1] ?? '', 80);
  return { name, servings: parseYield(yieldM?.[1] ?? yieldM?.[2]), ingredients };
}

/** Sayfadaki schema.org/Recipe: önce JSON-LD, yoksa microdata. Malzeme listesi bulunamazsa null */
export function extractRecipeLd(html: string): LdRecipe | null {
  return extractRecipeJsonLd(html) ?? extractRecipeMicrodata(html);
}

function extractRecipeJsonLd(html: string): LdRecipe | null {
  const re = /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    let data: unknown;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const r = findRecipe(data);
    if (!r) continue;
    const list = Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : [];
    const ingredients = list.map((x: unknown) => clean(x, 160)).filter(Boolean).slice(0, 40);
    if (!ingredients.length) continue;
    return { name: clean(r.name, 80), servings: parseYield(r.recipeYield), ingredients };
  }
  return null;
}

/** JSON-LD olmayan sayfalar için düz metin (betik, stil ve menüler atılır), en fazla max karakter. */
export function htmlToText(html: string, max = 12_000): string {
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '', 120);
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const text = decodeEntities(body).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  return `${title ? `Başlık: ${title}\n` : ''}${text}`.slice(0, max);
}
