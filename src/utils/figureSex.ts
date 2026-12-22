// 3B figür kullanıcının profilde (kayıtta) seçtiği cinsiyete göre gelir; seçilmemişse erkek figür.
import { useEffect, useState } from 'react';

const PROFILE_STORAGE_KEY = 'vitacore_user_profile'; // utils/aiClient.ts ile aynı (testte Firebase yüklenmesin diye buradan alınmaz)

export const PROFILE_EVENT = 'yemekgym-profile';
export const sexOf = (gender: unknown): 'man' | 'woman' => (gender === 'Kadın' ? 'woman' : 'man');
const read = () => { try { return sexOf(JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || '{}')?.gender); } catch { return 'man' as const; } };

export function useFigureSex(): 'man' | 'woman' {
  const [sex, setSex] = useState(read);
  useEffect(() => {
    const on = () => setSex(read());
    on();
    window.addEventListener(PROFILE_EVENT, on);
    return () => window.removeEventListener(PROFILE_EVENT, on);
  }, []);
  return sex;
}

/** Yeni telefonda oturum açılınca buluttaki profil bu cihaza yazılır (yerelde bu kullanıcınınki yoksa). */
export function syncProfile(uid: string, d: Record<string, unknown>): void {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) || 'null');
    if (p?.uid === uid && p.gender) return;
    if (!d.gender) return;
    const { age, gender, height, weight, targetWeight, activityLevel } = d;
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ uid, age, gender, height, weight, targetWeight, activityLevel }));
    window.dispatchEvent(new Event(PROFILE_EVENT));
  } catch { /* depolama kapalı: erkek figür kalır */ }
}
