// Aynı telefonda/tarayıcıda farklı bir hesapla giriş yapılırsa, önceki kişinin yerel
// sağlık verileri (adet, kilo, uyku, öğün geçmişi...) yeni hesaba görünmesin ve onun buluta karışmasın.
const OWNER_KEY = 'yemekgym_owner_uid';
// Tema ve dil kişisel veri değil, cihaz tercihi: hesap değişse de kalır
const KEEP = new Set([OWNER_KEY, 'vitacore_theme_v2', 'yemekgym_country', 'yemekgym_resched_lang']);
const PREFIXES = ['vitacore_', 'yemekgym_'];

let sealed = false;
/**
 * Yerel veriler silindi, sayfa yenilenecek: bellekteki eski durum (bekleyen zamanlayıcı, arka plana geçiş kaydı)
 * bu arada diske ya da yeni hesabın bulutuna geri yazılmasın. Yenilenince kendiliğinden kalkar.
 */
export function sealLocalData() {
  if (sealed) return;
  sealed = true;
  if (typeof Storage === 'undefined') return;
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k: string, v: string) {
    if (!PREFIXES.some((p) => String(k).startsWith(p))) set.call(this, k, v);
  };
}
export const isLocalDataSealed = () => sealed;

/** Yerel veriler başka bir hesaba aitse siler. Silme yapıldıysa true döner (sayfa yenilenmeli). */
export function claimLocalData(uid: string): boolean {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    localStorage.setItem(OWNER_KEY, uid);
    if (!owner || owner === uid) return false;
    const doomed: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && !KEEP.has(k) && PREFIXES.some((p) => k.startsWith(p))) doomed.push(k);
    }
    doomed.forEach((k) => localStorage.removeItem(k));
    // Önceki kişinin kurulu bildirimleri de yeni açılışta sıfırlansın (bkz. reminders.ts RESCHEDULE_KEY)
    if (doomed.length) localStorage.setItem('yemekgym_resched_lang', '1');
    for (const k of Object.keys(sessionStorage)) {
      if (k !== 'yemekgym_intro_seen' && PREFIXES.some((p) => k.startsWith(p))) sessionStorage.removeItem(k);
    }
    if (doomed.length) sealLocalData();
    return doomed.length > 0;
  } catch {
    return false;
  }
}
