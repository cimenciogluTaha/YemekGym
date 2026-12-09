// İngilizce modda ekrandaki metinleri YERİNDE çevirir. Yalnızca İngilizce modda yüklenir.
//
// React ile çakışmamak için kurallar:
//  - Düğüm eklenmez/silinmez/sarılmaz; yalnızca mevcut metin düğümünün nodeValue'su ve
//    placeholder/aria-label/title/alt öznitelikleri değiştirilir (tarayıcı çevirmenlerinin React'i
//    bozan "font ile sarma" davranışı yok).
//  - Yazdığımız değer WeakMap'te tutulur; gözlemci kendi değişikliğini tekrar işlemez.
//  - React bir düğümü kendi değeriyle güncellerse o yeni değer kaynak kabul edilip yeniden çevrilir.
//  - Girdi alanları, contenteditable ve data-i18n-skip ile işaretli kullanıcı içeriği atlanır.
import { t, translateString } from './index';

const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'NOSCRIPT']);
const written = new WeakMap<Node, string>();
const writtenAttr = new WeakMap<Element, Record<string, string>>();

/** Çevrilemeyen metinler (geliştirmede eksik listesi için): window.__i18nMiss */
const miss: Set<string> = ((window as any).__i18nMiss = new Set<string>());
const hasLetter = /[A-Za-zÇĞİÖŞÜçğıöşü]/;
const hasLetters = /[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/;

/** forAttr: girdi alanının kendi placeholder/aria-label'ı çevrilir, içeriği çevrilmez */
function skipped(el: Element | null, forAttr = false): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP_TAGS.has(e.tagName) && !(forAttr && e === el)) return true;
    if (e.hasAttribute('data-i18n-skip') || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function note(src: string) {
  const s = src.trim();
  if (s && hasLetters.test(s) && miss.size < 5000) miss.add(s);
}

function textNode(n: Text) {
  const v = n.nodeValue ?? '';
  if (written.get(n) === v) return; // kendi yazdığımız
  if (!hasLetter.test(v) || skipped(n.parentElement)) return;
  const out = translateString(v);
  if (out === null) { note(v); return; }
  if (out !== v) {
    written.set(n, out);
    n.nodeValue = out;
  }
}

function attrs(el: Element) {
  if (!ATTRS.some((a) => el.hasAttribute(a)) || skipped(el, true)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const w = writtenAttr.get(el);
    if (w && w[a] === v) continue;
    const out = translateString(v);
    if (out === null) { note(v); continue; }
    if (out !== v) {
      writtenAttr.set(el, { ...(w || {}), [a]: out });
      el.setAttribute(a, out);
    }
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { textNode(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (SKIP_TAGS.has(el.tagName) && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
  attrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = tw.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) textNode(n as Text);
    else attrs(n as Element);
    n = tw.nextNode();
  }
}

export function startDomTranslation() {
  walk(document.body);
  // Tarayıcı iletişim kutuları DOM'da değildir
  const alertBox = window.alert.bind(window), confirmBox = window.confirm.bind(window);
  window.alert = (m?: unknown) => alertBox(t(String(m ?? '')));
  window.confirm = (m?: string) => confirmBox(t(String(m ?? '')));
  if (document.title) document.title = translateString(document.title) ?? document.title;
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') textNode(r.target as Text);
      else if (r.type === 'attributes') attrs(r.target as Element);
      else r.addedNodes.forEach(walk);
    }
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
