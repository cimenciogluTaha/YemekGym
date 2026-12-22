// Yapay zekâ yorumu bazen eksik alanla gelebiliyor; ekran `insights.map` ile çökmesin.
export interface TrendAnalysis { headline: string; insights: string[]; suggestion: string; isAI: boolean }

/** Gösterilebilir bir yorum ise temizlenmiş hâli, değilse null. */
export function readAnalysis(v: any): TrendAnalysis | null {
  if (!v || typeof v !== 'object' || typeof v.isAI !== 'boolean' || typeof v.headline !== 'string' || !v.headline.trim()) return null;
  return {
    headline: v.headline,
    insights: Array.isArray(v.insights) ? v.insights.filter((x: unknown) => typeof x === 'string' && x.trim()) : [],
    suggestion: typeof v.suggestion === 'string' ? v.suggestion : '',
    isAI: v.isAI,
  };
}
