// Eski profil formu, hiçbir şey girilmeden kaydedildiğinde bu hazır değerleri yazıyordu.
// Birebir bu birleşim kişinin gerçek bilgisi olmayabilir; kullanıcıdan bir kez onay istenir.
export function looksLikeOldDefaults(p: unknown): boolean {
  const d = (p ?? {}) as Record<string, unknown>;
  return Number(d.age) === 25 && d.gender === 'Erkek' && Number(d.height) === 175 && Number(d.weight) === 75 && Number(d.targetWeight) === 70;
}
