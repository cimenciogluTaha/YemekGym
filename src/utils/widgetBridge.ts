import { registerPlugin } from '@capacitor/core';
import type { WidgetData } from './native';

/** Yerel köprü (Android: WidgetBridgePlugin.java, iPhone: WidgetBridgePlugin.swift; iPhone'da yalnızca ilk iki yöntem ve setKeepAwake var). Tek yerde kaydedilir. */
export const WidgetBridge = registerPlugin<{
  update(d: WidgetData): Promise<void>;
  takePendingWater(): Promise<{ ml: number; date: string; oldMl: number; oldDate: string }>;
  setSystemBars(o: { color: string; light: boolean }): Promise<void>;
  setKeepAwake(o: { on: boolean }): Promise<void>;
  setQuietHours(o: { from: number; to: number }): Promise<void>;
  takeMealSkips(): Promise<{ skips: string }>;
}>('WidgetBridge');
