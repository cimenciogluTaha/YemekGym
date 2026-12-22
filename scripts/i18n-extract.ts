// Kaynak koddan çevrilecek Türkçe metinleri çıkarır (TypeScript ayrıştırıcısıyla).
//  - JSX metinleri
//  - JSX özniteliklerindeki metinler (className, key, id, type... hariç)
//  - toast/triggerNotification/t/confirm çağrılarının metin argümanları
//  - label/desc/title/name/... adlı nesne alanları
//  - Türkçe harf içeren diğer tüm metinler
// Değişkenli şablonlar (`Ramazan'a ${n} gün var`) {0}, {1} yer tutuculu kalıp olarak döner.
// Kullanım: node --import tsx scripts/i18n-extract.ts > i18n-strings.json
import ts from 'typescript';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKIP_ATTRS = new Set(['className', 'key', 'id', 'type', 'name', 'href', 'src', 'role', 'accept', 'capture', 'inputMode', 'autoComplete', 'htmlFor', 'value', 'defaultValue', 'method', 'target', 'rel', 'viewBox', 'd', 'fill', 'stroke', 'strokeLinecap', 'strokeLinejoin', 'transform', 'xmlns', 'preserveAspectRatio', 'loading', 'decoding', 'pattern', 'form', 'dir', 'lang', 'enterKeyHint', 'aria-hidden', 'aria-live', 'aria-current', 'aria-checked', 'aria-expanded', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'data-no-swipe', 'data-i18n-skip', 'style']);
const TEXT_PROPS = /^(label|desc|description|title|name|body|text|placeholder|message|hint|tip|unit|subtitle|headline|why|note|reason|summary|question|answer|cta|empty|error|success|caption|short|long|detail|details|tagline|category|benefit|instructions?|advice|feeling|tips?)$/;
const CALLS = /^(toast|toast\.success|toast\.error|toast\.loading|triggerNotification|t|confirm|alert|setError|setAiRecipeError|setAiWorkoutError|showToast|notify)$/;
const TR_LETTERS = /[çğıöşüÇĞİÖŞÜ]/;
const IDENT = /^[a-z0-9_.:\-/#%@]+$/i;

export interface Extracted { statics: string[]; templates: string[]; where: Record<string, string> }

const isUiText = (s: string) => {
  const t = s.trim();
  if (t.length < 2 || !/[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/.test(t)) return false;
  if (/^(https?:|\/|\.\/|vitacore_|yemekgym_|data:|#|rgba?\(|var\(|bg-|text-|border-)/.test(t)) return false;
  if (IDENT.test(t) && !TR_LETTERS.test(t) && !/^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+$/.test(t)) return false;
  return true;
};

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'i18n') walkFiles(p, out); }
    else if (/\.(tsx?|jsx?)$/.test(f) && !f.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** {koşul ? 'Kaydet' : 'Tekrar dene'} ve {x || 'Yok'}: Türkçe harf içermese de ekranda görünen metin */
function shownInJsx(node: ts.Node): boolean {
  let c: ts.Node = node, p = node.parent;
  while (p) {
    if (ts.isParenthesizedExpression(p)) { c = p; p = p.parent; continue; }
    if (ts.isConditionalExpression(p) && p.condition !== c) { c = p; p = p.parent; continue; }
    if (ts.isBinaryExpression(p) && /^(\|\||&&|\?\?)$/.test(p.operatorToken.getText()) && p.right === c) { c = p; p = p.parent; continue; }
    if (!ts.isJsxExpression(p)) return false;
    return !(p.parent && ts.isJsxAttribute(p.parent) && SKIP_ATTRS.has(p.parent.name.getText()));
  }
  return false;
}

/** Öğenin içinde doğrudan görünen metin ({x ? 'gizle' : 'göster'}): tek küçük sözcük de olsa çevrilmeli */
function childText(node: ts.Node): boolean {
  let p = node.parent;
  while (p && (ts.isParenthesizedExpression(p) || ts.isConditionalExpression(p) || (ts.isBinaryExpression(p) && /^(\|\||&&|\?\?)$/.test(p.operatorToken.getText())))) p = p.parent;
  return !!p && ts.isJsxExpression(p) && !!p.parent && !ts.isJsxAttribute(p.parent);
}

export function extract(root = 'src'): Extracted {
  const statics = new Set<string>();
  const templates = new Set<string>();
  const where: Record<string, string> = {};
  const add = (set: Set<string>, s: string, file: string) => {
    const t = s.replace(/\s+/g, ' ').trim();
    if (!isUiText(t)) return;
    set.add(t);
    if (!where[t]) where[t] = file;
  };

  for (const file of walkFiles(root)) {
    const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: ts.Node) => {
      // Ekranda çevrilmeyen alanlar: data-i18n-skip ile işaretli öğeler ve konsol kayıtları
      if ((ts.isJsxElement(node) && node.openingElement.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText() === 'data-i18n-skip'))
        || (ts.isJsxSelfClosingElement(node) && node.attributes.properties.some((a) => ts.isJsxAttribute(a) && a.name.getText() === 'data-i18n-skip'))
        || (ts.isCallExpression(node) && /^console\./.test(node.expression.getText()))) return;
      if (ts.isJsxText(node)) {
        // JSX metni her zaman ekrandadır: "yaz.", "yorum" gibi tek küçük sözcükler de çevrilmeli
        const raw = node.getText().replace(/\s+/g, ' ').trim();
        if (/[A-Za-zÇĞİÖŞÜçğıöşü]{2,}|\b[KY]\b/.test(raw)) { statics.add(raw); where[raw] ??= file; }
      } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        const p = node.parent;
        const text = node.text;
        let take = TR_LETTERS.test(text);
        if (p && ts.isJsxAttribute(p)) take = !SKIP_ATTRS.has(p.name.getText());
        else if (p && ts.isJsxExpression(p) && p.parent && ts.isJsxAttribute(p.parent)) take = !SKIP_ATTRS.has(p.parent.name.getText()) && (take || isUiText(text));
        else if (p && ts.isJsxExpression(p)) take = true;
        else if (!take && shownInJsx(node) && isUiText(text)) take = true;
        else if (p && ts.isCallExpression(p) && CALLS.test(p.expression.getText())) take = true;
        else if (p && ts.isPropertyAssignment(p) && p.initializer === node && TEXT_PROPS.test(p.name.getText())) take = true;
        // import yolları, karşılaştırma ve anahtar olarak kullanılan metinler
        if (p && (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isElementAccessExpression(p))) take = false;
        if (!take && shownInJsx(node) && childText(node) && /[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/.test(text)) { statics.add(text.trim()); where[text.trim()] ??= file; }
        if (p && ts.isJsxAttribute(p) && p.name.getText() === 'placeholder' && /\b[KY]\b/.test(text)) { statics.add(text); where[text] ??= file; }
        if (take) add(statics, text, file);
      } else if (ts.isTemplateExpression(node)) {
        // `Önce ${a} sonra ${b}` → "Önce {0} sonra {1}"
        let s = node.head.text;
        node.templateSpans.forEach((sp, i) => { s += `{${i}}` + sp.literal.text; });
        const p = node.parent;
        const literalPart = node.head.text + node.templateSpans.map((x) => x.literal.text).join('');
        const inClass = p && ts.isJsxExpression(p) && p.parent && ts.isJsxAttribute(p.parent) && SKIP_ATTRS.has(p.parent.name.getText());
        if (!inClass && (TR_LETTERS.test(literalPart) || (p && ts.isJsxExpression(p))) && isUiText(literalPart)) add(templates, s, file);
      }
      ts.forEachChild(node, visit);
    };
    visit(src);
  }
  return { statics: [...statics].sort(), templates: [...templates].sort(), where };
}

if (process.argv[1]?.includes('i18n-extract')) {
  const r = extract();
  process.stdout.write(JSON.stringify(r, null, 1));
}
