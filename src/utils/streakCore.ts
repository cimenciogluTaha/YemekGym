// Seri sayımı. Koruma: zincirde 7 günde en fazla 1 kaçırılan gün seriyi bozmaz (sayılmaz, yalnızca köprü olur).
// Art arda iki kaçırılan gün ya da 7 gün içinde ikinci kaçırma seriyi bitirir.

/** met(i): bugünden i gün önce hedef tutturuldu mu. start: saymaya başlanan gün (bugün tamamlanmadıysa 1). */
export function chain(met: (i: number) => boolean, start: number, max: number, protect: boolean): { count: number; protected: number } {
  let count = 0, used = 0, lastFreeze = -Infinity;
  for (let i = start; i < max; i++) {
    if (met(i)) { count++; continue; }
    // Köprü yalnızca öncesinde de kayıt varsa ve son korumadan beri 7 gün geçtiyse
    if (protect && count > 0 && i - lastFreeze > 7 && met(i + 1)) { used++; lastFreeze = i; continue; }
    break;
  }
  return { count, protected: used };
}
