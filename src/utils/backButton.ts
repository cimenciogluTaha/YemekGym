/**
 * Android geri tuşu / geri hareketi.
 * Sıra: 1) en üstteki açık pencereyi kapat  2) sekmeden Özet'e dön  3) "Çıkmak için tekrar bas"
 * Pencereler useBackClose(açık, kapat) ile kendini kaydeder; en son açılan ilk kapanır.
 */
import { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

type Closer = { close: () => void };
const stack: Closer[] = [];

/** Açıkken geri tuşu bu pencereyi kapatır. */
export function useBackClose(open: boolean, close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (!open) return;
    const entry: Closer = { close: () => ref.current() };
    stack.push(entry);
    return () => {
      const i = stack.lastIndexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [open]);
}

/** Bileşen yalnızca açıkken çizildiyse (koşullu render) bunu kullan. */
export function useBackCloseWhileMounted(close: () => void) {
  useBackClose(true, close);
}

/**
 * Uygulama düzeyinde dinleyici. onRoot: pencere yokken çağrılır; true dönerse olay tüketilmiştir
 * (ör. Özet'e dönüldü). Aksi hâlde çift basışta uygulama kapanır.
 */
export function listenBackButton(onRoot: () => boolean, onExitHint: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let lastPress = 0;
  let handle: { remove: () => void } | null = null;
  App.addListener('backButton', () => {
    const top = stack[stack.length - 1];
    if (top) { top.close(); return; }
    if (onRoot()) return;
    const now = Date.now();
    if (now - lastPress < 2000) { App.exitApp(); return; }
    lastPress = now;
    onExitHint();
  }).then((h) => { handle = h; });
  return () => handle?.remove();
}
