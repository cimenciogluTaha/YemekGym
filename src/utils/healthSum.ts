// Ham sağlık kayıtlarından günlük toplam. Health Connect'in kendi toplamı boş gelirse (kaynak uygulama
// öncelik listesinde değilse olabilir) bu yedek kullanılır.
export interface RawSample { value: number; startDate: string; sourceId?: string; sourceName?: string }

/** Gün → toplam. Telefon ve saat aynı adımı ayrı ayrı yazabildiği için her gün en yüksek tek kaynak alınır, kaynaklar toplanmaz. */
export function dailyTotals(samples: RawSample[], dayOf: (iso: string) => string): Map<string, { total: number; source: string }> {
  const acc = new Map<string, Map<string, number>>();
  for (const s of samples) {
    const n = Number(s.value);
    if (!(n > 0)) continue;
    const day = dayOf(s.startDate), src = s.sourceName || s.sourceId || '';
    const m = acc.get(day) ?? new Map<string, number>();
    m.set(src, (m.get(src) ?? 0) + n);
    acc.set(day, m);
  }
  return new Map([...acc].map(([day, m]) => {
    const [source, total] = [...m].sort((a, b) => b[1] - a[1])[0];
    return [day, { total, source }];
  }));
}
