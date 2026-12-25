/**
 * Firestore yazması internet yokken hiç sonuçlanmaz (sıraya alınır, bağlantı gelince gönderilir).
 * Ekran bunu sonsuza dek beklemesin: süre dolunca false döner, yazma arkada sürer. Sunucu reddederse hata verir.
 */
export function settle(write: Promise<unknown>, ms = 6000): Promise<boolean> {
  let id: ReturnType<typeof setTimeout>;
  const late = new Promise<boolean>((r) => { id = setTimeout(() => r(false), ms); });
  return Promise.race([write.then(() => true), late]).finally(() => clearTimeout(id));
}
