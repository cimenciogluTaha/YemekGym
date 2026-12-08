// Yalnızca telefonda tutulan kişisel verilerin (adet, uyku, kilo, oruç, takviye, alışveriş listesi...)
// kullanıcının kendi users/{uid}/backup/local belgesine yedeklenmesi ve yeni cihazda geri yüklenmesi.
// Firestore kuralı: bu belgeyi yalnızca sahibi okur/yazar.
//
// Güvenlik ilkeleri:
//  - Geri yükleme yalnızca telefonda OLMAYAN anahtarları yazar; yerel veri asla ezilmez.
//  - Yükleme, geri yükleme bitmeden başlamaz ve buluttaki veriyle birleştirilerek yapılır;
//    böylece yeni/boş bir telefon buluttaki yedeği silemez.
//  - Yalnızca veri değiştiğinde ve en sık 20 sn'de bir yazılır (ücretsiz kota içinde kalır).
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';

const BACKUP_KEYS = [
  'vitacore_user_profile', 'vitacore_profile_macros', 'vitacore_current_weight', 'vitacore_weight_history',
  'vitacore_sleep_logs', 'vitacore_period_logs', 'vitacore_period_length', 'vitacore_cycle_length',
  'vitacore_last_period_date', 'vitacore_fasting_start', 'vitacore_workout_tracker', 'vitacore_muscle_fatigue',
  'vitacore_shopping_list', 'vitacore_custom_recipes', 'vitacore_supplements', 'vitacore_plan_settings',
  'vitacore_reminders', 'vitacore_voice_autoadd', 'vitacore_badges_seen', 'vitacore_wellness_points',
  'vitacore_weekly_report', 'vitacore_trend_analysis', 'vitacore_ai_health_report', 'vitacore_login_history',
  'vitacore_theme_v2', 'yemekgym_quick_foods', 'vitacore_strength_log', 'yemekgym_meal_templates', 'yemekgym_muscle_load', 'yemekgym_set_log',
  'yemekgym_pantry', 'yemekgym_prices', 'yemekgym_list_analysis', 'yemekgym_list_menu', 'yemekgym_equipment',
];
const MAX_BYTES = 800_000; // Firestore belge sınırı 1 MB; pay bırak
const MIN_INTERVAL_MS = 20_000;
const RESTORED_FLAG = 'yemekgym_backup_restored';

const backupRef = (uid: string) => doc(db, 'users', uid, 'backup', 'local');
const keysFor = (uid: string) => [...BACKUP_KEYS, `vitacore_onboarded_${uid}`];

function readLocal(uid: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keysFor(uid)) {
    const v = localStorage.getItem(k);
    if (v != null) out[k] = v;
  }
  return out;
}

/** Bulut yedeğindeki, telefonda olmayan anahtarları yazar. Kaç anahtar yazıldığını döndürür. */
async function restore(uid: string): Promise<{ written: number; cloud: Record<string, string> }> {
  const snap = await getDoc(backupRef(uid));
  const cloud = (snap.exists() ? (snap.data().data as Record<string, string>) : null) ?? {};
  let written = 0;
  for (const k of keysFor(uid)) {
    const v = cloud[k];
    if (typeof v === 'string' && localStorage.getItem(k) == null) {
      localStorage.setItem(k, v);
      written++;
    }
  }
  return { written, cloud };
}

/**
 * Oturum açan kullanıcı için yedeklemeyi başlatır; durdurma fonksiyonu döndürür.
 * Yeni cihazda veri geri yüklendiyse sayfayı bir kez yeniler (uygulama durumu yerel depodan okunur).
 */
export function startCloudBackup(uid: string): () => void {
  let stopped = false;
  let cloud: Record<string, string> = {};
  let lastSent = '';
  let lastAt = 0;
  let ready = false;
  let pending: ReturnType<typeof setTimeout> | null = null;

  const upload = async () => {
    if (!ready || stopped) return;
    const merged = { ...cloud, ...readLocal(uid) };
    const json = JSON.stringify(merged);
    if (json === lastSent) return;
    if (json.length > MAX_BYTES) {
      console.warn('[yedek] Veri çok büyük, yedeklenmedi:', json.length);
      return;
    }
    try {
      await setDoc(backupRef(uid), { data: merged, updatedAt: Date.now(), version: 1 });
      lastSent = json;
      lastAt = Date.now();
      cloud = merged;
    } catch (e: any) {
      console.warn('[yedek] Buluta yazılamadı:', e?.code || e?.message);
    }
  };

  const schedule = () => {
    if (pending || stopped) return;
    const wait = Math.max(0, MIN_INTERVAL_MS - (Date.now() - lastAt));
    pending = setTimeout(() => { pending = null; upload(); }, wait);
  };

  restore(uid)
    .then(({ written, cloud: c }) => {
      if (stopped) return;
      cloud = c;
      lastSent = JSON.stringify(c);
      ready = true;
      if (written > 0 && !sessionStorage.getItem(RESTORED_FLAG)) {
        sessionStorage.setItem(RESTORED_FLAG, '1');
        window.location.reload();
        return;
      }
      schedule();
    })
    .catch((e) => console.warn('[yedek] Geri yüklenemedi:', e?.code || e?.message)); // ready=false: yükleme de yapılmaz

  // Değişiklikleri yakala: periyodik kontrol + uygulama arka plana geçerken hemen kaydet
  const tick = setInterval(schedule, MIN_INTERVAL_MS);
  const onHide = () => { if (document.visibilityState === 'hidden') upload(); };
  document.addEventListener('visibilitychange', onHide);

  return () => {
    stopped = true;
    clearInterval(tick);
    if (pending) clearTimeout(pending);
    document.removeEventListener('visibilitychange', onHide);
  };
}

/** Hesap silinirken yedek belgesini de siler. */
export async function deleteCloudBackup(uid: string) {
  await deleteDoc(backupRef(uid));
}
