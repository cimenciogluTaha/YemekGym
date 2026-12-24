/**
 * Kayıtta seçilen ya da girişte yazılan şifre bilinen veri sızıntılarında geçiyor mu? (Have I Been Pwned, ücretsiz)
 * Şifre cihazdan çıkmaz: SHA-1 özetinin yalnızca ilk 5 karakteri sorulur, eşleşme cihazda aranır.
 * SHA-1 burada saklama için değil, servisin sorgu biçimi olduğu için kullanılır.
 * Servise ulaşılamazsa kayıt ve giriş engellenmez (false döner).
 */
export async function isLeakedPassword(password: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const res = await fetcher(`https://api.pwnedpasswords.com/range/${hex.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' }, // yanıt boyundan özet tahmin edilemesin
      signal: AbortSignal.timeout(4000),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    });
    if (!res.ok) return false;
    const suffix = hex.slice(5);
    return (await res.text()).split('\n').some((line) => {
      const [hash, count] = line.trim().split(':');
      return hash === suffix && Number(count) > 0; // 0 olanlar dolgu satırı
    });
  } catch {
    return false;
  }
}
