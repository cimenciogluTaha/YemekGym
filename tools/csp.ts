// Telefon uygulamasının sayfası Vercel'den gelmez, bu yüzden vercel.json'daki CSP başlığı orada geçerli değildir.
// Aynı kural derlemede index.html'e de yazılır: uygulamaya sızan yabancı bir betik çalışamaz.
// Tek kaynak vercel.json: oraya eklenen adres buraya da geçer.
import { readFileSync } from 'node:fs';

const API = 'https://yemek-gym.vercel.app';
// iPhone'da sayfanın adresi capacitor://localhost; özel şemada 'self' yetmezse diye açıkça yazılır
const IOS = 'capacitor://localhost';

export function appCsp(vercelJson: string): string {
  const all = JSON.parse(vercelJson).headers.flatMap((h: any) => h.headers) as { key: string; value: string }[];
  const web = all.find((h) => h.key === 'Content-Security-Policy')!.value;
  return web.split(';').map((d) => d.trim())
    .filter((d) => d && !d.startsWith('frame-ancestors')) // <meta> içinde desteklenmez (web'de başlık uygular)
    .map((d) => (d.includes("'self'") && !/^(base-uri|form-action)/.test(d) ? `${d} ${IOS}` : d))
    .map((d) => (d.startsWith('connect-src') ? `${d} ${API}` : d))
    .join('; ');
}

/** Yalnızca derlemede: geliştirme sunucusu satır içi betik kullanır. */
export const cspPlugin = () => ({
  name: 'yemekgym-csp',
  apply: 'build' as const,
  transformIndexHtml: {
    order: 'post' as const,
    handler: (html: string) => html.replace('<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${appCsp(readFileSync('vercel.json', 'utf8'))}" />`),
  },
});
