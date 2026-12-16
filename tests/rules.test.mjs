import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, deleteDoc, writeBatch, increment, serverTimestamp, arrayUnion, arrayRemove, collection, addDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
// Firestore güvenlik kuralları testleri. Çalıştır: npm run test:rules (Java + Firebase emülatörü gerekir)
const env = await initializeTestEnvironment({ projectId: "demo-yg", firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8085 } });
const db = (u) => env.authenticatedContext(u).firestore();
const legacyA = { id: "1", author: "A", authorId: "alice", text: "eski", createdAt: 1 };
const legacyB = { id: "2", author: "B", authorId: "bob", text: "eski2", createdAt: 2 };
async function seed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore();
    await setDoc(doc(f, "recipes/r1"), { authorId: "owner", title: "T", description: "D", likes: 0, likedBy: [], comments: 3, commentsList: [legacyA, legacyB] });
    await setDoc(doc(f, "recipes/r1/comments/c1"), { authorId: "alice", author: "A", text: "hi", createdAt: new Date() });
  });
}
// Hız sınırı damgası: paylaşımla aynı işlemde rateLimits/{uid} alanı sunucu saatine ayarlanır
const stamp = (f, u, k, b) => b.set(doc(f, `rateLimits/${u}`), { [k]: serverTimestamp() }, { merge: true });
// Tek işlemde: belge + damga
const withStamp = (u, k, path, data) => { const f = db(u); const b = writeBatch(f); b.set(doc(f, path), data); stamp(f, u, k, b); return b.commit(); };
const addComment = (u, id, data = {}, counter = true) => {
  const f = db(u); const b = writeBatch(f);
  stamp(f, u, "commentAt", b);
  b.set(doc(f, `recipes/r1/comments/${id}`), { authorId: u, author: "X", text: "selam", createdAt: serverTimestamp(), ...data });
  if (counter) b.update(doc(f, "recipes/r1"), { comments: increment(1), lastCommentId: id });
  return b.commit();
};
const delComment = (u, id) => { const f = db(u); const b = writeBatch(f);
  b.delete(doc(f, `recipes/r1/comments/${id}`)); b.update(doc(f, "recipes/r1"), { comments: increment(-1), lastCommentId: id }); return b.commit(); };
let pass = 0, fail = 0;
async function t(name, fn, expectOk) {
  await seed();
  try { await (expectOk ? assertSucceeds(fn()) : assertFails(fn())); pass++; console.log("✓", name); }
  catch (e) { fail++; console.log("✗", name, e.message?.slice(0, 120)); }
}
await t("Yorum + sayaç eklenir", () => addComment("bob", "c2"), true);
await t("Sayaç yorumsuz artırılamaz", () => updateDoc(doc(db("bob"), "recipes/r1"), { comments: increment(1), lastCommentId: "zzz" }), false);
await t("Sayaç mevcut yoruma işaret ederek artırılamaz", () => updateDoc(doc(db("bob"), "recipes/r1"), { comments: increment(1), lastCommentId: "c1" }), false);
await t("Sayaç +5 yapılamaz", () => { const f=db("bob"); const b=writeBatch(f); stamp(f,"bob","commentAt",b); b.set(doc(f,"recipes/r1/comments/c3"),{authorId:"bob",author:"X",text:"s",createdAt:serverTimestamp()}); b.update(doc(f,"recipes/r1"),{comments:increment(5),lastCommentId:"c3"}); return b.commit(); }, false);
await t("Başkası adına yorum yazılamaz", () => addComment("bob", "c2", { authorId: "alice" }), false);
await t("Tarih uydurulamaz", () => addComment("bob", "c2", { createdAt: new Date(0) }), false);
await t("Fazla alan eklenemez", () => addComment("bob", "c2", { likes: 99 }), false);
await t("1000+ karakter yorum reddedilir", () => addComment("bob", "c2", { text: "a".repeat(1001) }), false);
await t("Yorum değiştirilemez (yazarı bile)", () => updateDoc(doc(db("alice"), "recipes/r1/comments/c1"), { text: "değişti" }), false);
await t("Başkasının yorumu silinemez", () => delComment("bob", "c1"), false);
await t("Kendi yorumunu silebilir", () => delComment("alice", "c1"), true);
await t("Tarif sahibi yorumu silebilir", () => delComment("owner", "c1"), true);
await t("Eski listeye sahte yorum eklenemez", () => updateDoc(doc(db("bob"), "recipes/r1"), { commentsList: arrayUnion({ id: "9", author: "A", authorId: "alice", text: "sahte", createdAt: 3 }), comments: increment(1) }), false);
await t("Eski listeden başkasının yorumu silinemez", () => updateDoc(doc(db("bob"), "recipes/r1"), { commentsList: arrayRemove(legacyA), comments: increment(-1) }), false);
await t("Eski listeden kendi yorumunu silebilir", () => updateDoc(doc(db("bob"), "recipes/r1"), { commentsList: arrayRemove(legacyB), comments: increment(-1) }), true);
await t("Tarif sahibi eski yorumu silebilir", () => updateDoc(doc(db("owner"), "recipes/r1"), { commentsList: arrayRemove(legacyA), comments: increment(-1) }), true);
await t("Eski liste tamamen silinemez (sahibi değilse)", () => updateDoc(doc(db("bob"), "recipes/r1"), { commentsList: [], comments: 1 }), false);
await t("Beğeni eklenir", () => updateDoc(doc(db("bob"), "recipes/r1"), { likedBy: arrayUnion("bob"), likes: 1 }), true);
await t("Beğeni sayısı şişirilemez", () => updateDoc(doc(db("bob"), "recipes/r1"), { likedBy: arrayUnion("bob"), likes: 100 }), false);
await t("Başkası adına beğeni eklenemez", () => updateDoc(doc(db("bob"), "recipes/r1"), { likedBy: arrayUnion("alice"), likes: 1 }), false);
await t("Sahte yorumla tarif oluşturulamaz", () => setDoc(doc(db("bob"), "recipes/r2"), { authorId: "bob", title: "T", description: "D", likes: 0, likedBy: [], comments: 0, commentsList: [legacyA] }), false);
await t("Beğeniyle tarif oluşturulamaz", () => setDoc(doc(db("bob"), "recipes/r2"), { authorId: "bob", title: "T", description: "D", likes: 0, likedBy: ["alice"], comments: 0, commentsList: [] }), false);
const recipe = (extra = {}) => ({ authorId: "bob", author: "Bob", authorAvatar: "B", title: "T", description: "D", macros: "Hesaplanıyor...",
  likes: 0, likedBy: [], comments: 0, tags: ["Yeni"], commentsList: [], createdAt: serverTimestamp(), ...extra });
await t("Normal tarif oluşturulur", () => withStamp("bob", "recipeAt", "recipes/r2", recipe()), true);
await t("Hız damgası olmadan tarif oluşturulamaz", () => setDoc(doc(db("bob"), "recipes/r2"), recipe()), false);
await t("Tarife fazladan alan eklenemez", () => withStamp("bob", "recipeAt", "recipes/r2", recipe({ junk: "x".repeat(5000) })), false);
await t("Tarife 5'ten fazla etiket eklenemez", () => withStamp("bob", "recipeAt", "recipes/r2", recipe({ tags: ["a", "b", "c", "d", "e", "f"] })), false);
await t("Tarif tarihi uydurulamaz", () => withStamp("bob", "recipeAt", "recipes/r2", recipe({ createdAt: new Date(0) })), false);
await t("Bir dakika dolmadan ikinci tarif paylaşılamaz", async () => {
  await withStamp("bob", "recipeAt", "recipes/r2", recipe());
  return withStamp("bob", "recipeAt", "recipes/r3", recipe()); }, false);
await t("Süre dolunca yeni tarif paylaşılır", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "rateLimits/bob"), { recipeAt: new Date(Date.now() - 120_000) }));
  return withStamp("bob", "recipeAt", "recipes/r3", recipe()); }, true);
await t("Hız damgası geriye alınamaz", async () => {
  await withStamp("bob", "recipeAt", "recipes/r2", recipe());
  return setDoc(doc(db("bob"), "rateLimits/bob"), { recipeAt: new Date(0) }); }, false);
await t("Başkasının hız damgası okunamaz", () => import("firebase/firestore").then(m => m.getDoc(doc(db("bob"), "rateLimits/alice"))), false);
await t("Art arda yorum yazılamaz (5 sn)", async () => { await addComment("bob", "c2"); return addComment("bob", "c3"); }, false);
await t("Başkasının tarifi düzenlenemez", () => updateDoc(doc(db("bob"), "recipes/r1"), { title: "hack" }), false);
await t("Giriş yapmadan yorum okunamaz", () => import("firebase/firestore").then(m => m.getDocs(collection(env.unauthenticatedContext().firestore(), "recipes/r1/comments"))), false);
const errDoc = (extra = {}) => ({ message: "x", stack: "s", where: "window", page: "/", platform: "web", version: "dev", at: serverTimestamp(), ...extra });
await t("Hata raporu yazılır", () => addDoc(collection(db("bob"), "clientErrors"), errDoc()), true);
await t("Hata raporu okunamaz", () => import("firebase/firestore").then(m => m.getDocs(collection(db("bob"), "clientErrors"))), false);
await t("Hata raporuna kişisel alan eklenemez", () => addDoc(collection(db("bob"), "clientErrors"), errDoc({ email: "a@b.c" })), false);
await t("Girişsiz hata raporu yazılamaz", () => addDoc(collection(env.unauthenticatedContext().firestore(), "clientErrors"), errDoc()), false);
await t("Başkasının profili okunamaz", () => import("firebase/firestore").then(m => m.getDoc(doc(db("bob"), "users/alice"))), false);
const duel = (extra = {}) => ({ challengerId: "bob", challengerName: "B", challengedId: "alice", challengedName: "A", status: "active", challengerScore: 0, challengedScore: 0, createdAt: serverTimestamp(), ...extra });
const seedDuel = () => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "duels/d1"), { ...duel(), createdAt: 1 }));
await t("Düello başlatılır", () => withStamp("bob", "duelAt", "duels/d2", duel()), true);
await t("Hız damgası olmadan düello başlatılamaz", () => setDoc(doc(db("bob"), "duels/d2"), duel()), false);
await t("Art arda düello başlatılamaz (30 sn)", async () => { await withStamp("bob", "duelAt", "duels/d2", duel()); return withStamp("bob", "duelAt", "duels/d3", duel()); }, false);
await t("Puanlı düello başlatılamaz", () => withStamp("bob", "duelAt", "duels/d2", duel({ challengerScore: 999 })), false);
await t("Başkası adına düello başlatılamaz", () => withStamp("bob", "duelAt", "duels/d2", duel({ challengerId: "carol" })), false);
await t("Düello tarihi uydurulamaz", () => withStamp("bob", "duelAt", "duels/d3", duel({ createdAt: new Date(Date.now() + 9e9) })), false);
await t("Düello puanı elle değiştirilemez", async () => { await seedDuel(); return updateDoc(doc(db("alice"), "duels/d1"), { challengedScore: 500 }); }, false);
await t("Düello tarafları değiştirilemez", async () => { await seedDuel(); return updateDoc(doc(db("alice"), "duels/d1"), { challengerId: "carol" }); }, false);
await t("Düello bitirilebilir", async () => { await seedDuel(); return updateDoc(doc(db("alice"), "duels/d1"), { status: "finished" }); }, true);
await t("Yabancı düelloyu göremez", async () => { await seedDuel(); return import("firebase/firestore").then(m => m.getDoc(doc(db("carol"), "duels/d1"))); }, false);
const fr = (extra = {}) => ({ senderId: "bob", receiverId: "alice", status: "pending", createdAt: serverTimestamp(), ...extra });
await t("Arkadaşlık isteği gönderilir", () => withStamp("bob", "friendAt", "friendRequests/bob_alice", fr()), true);
await t("İstek rastgele kimlikle açılamaz", () => withStamp("bob", "friendAt", "friendRequests/f1", fr()), false);
await t("İstek başkası adına kimlikle açılamaz", () => withStamp("bob", "friendAt", "friendRequests/bob_carol", fr()), false);
await t("Hız damgası olmadan istek gönderilemez", () => setDoc(doc(db("bob"), "friendRequests/bob_alice"), fr()), false);
await t("Aynı kişiye ikinci istek gönderilemez", async () => {
  await withStamp("bob", "friendAt", "friendRequests/bob_alice", fr());
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "rateLimits/bob"), { friendAt: new Date(Date.now() - 60_000) }));
  return withStamp("bob", "friendAt", "friendRequests/bob_alice", fr()); }, false);
await t("Art arda farklı kişilere istek gönderilemez (10 sn)", async () => {
  await withStamp("bob", "friendAt", "friendRequests/bob_alice", fr());
  return withStamp("bob", "friendAt", "friendRequests/bob_carol", fr({ receiverId: "carol" })); }, false);
await t("Kabul edilmiş istek uydurulamaz", () => withStamp("bob", "friendAt", "friendRequests/bob_alice", fr({ status: "accepted" })), false);
await t("İsteğe fazla alan eklenemez", () => withStamp("bob", "friendAt", "friendRequests/bob_alice", fr({ note: "x".repeat(5000) })), false);
await t("İstek tarihi uydurulamaz", () => withStamp("bob", "friendAt", "friendRequests/bob_alice", fr({ createdAt: new Date(Date.now() + 9e9) })), false);
// Liderlik tablosu: puan uydurulamaz
const pp = (extra = {}) => ({ displayName: "Bob", stepsCount: 10000, streak: 4, score: 1700, updatedAt: new Date().toISOString(), ...extra });
await t("Gerçekçi puan yazılır", () => setDoc(doc(db("bob"), "publicProfiles/bob"), pp()), true);
await t("Formülü aşan puan yazılamaz", () => setDoc(doc(db("bob"), "publicProfiles/bob"), pp({ score: 999999999 })), false);
await t("100 bin üstü adım yazılamaz", () => setDoc(doc(db("bob"), "publicProfiles/bob"), pp({ stepsCount: 5e6, score: 1 })), false);
await t("10 yıldan uzun seri yazılamaz", () => setDoc(doc(db("bob"), "publicProfiles/bob"), pp({ streak: 99999, score: 1 })), false);
await t("Eksi puan yazılamaz", () => setDoc(doc(db("bob"), "publicProfiles/bob"), pp({ score: -5 })), false);
await t("Yalnızca ad güncellenir (merge)", async () => { await setDoc(doc(db("bob"), "publicProfiles/bob"), pp());
  return setDoc(doc(db("bob"), "publicProfiles/bob"), { displayName: "Bobby", updatedAt: new Date().toISOString() }, { merge: true }); }, true);
await t("Başkasının puanı yazılamaz", () => setDoc(doc(db("bob"), "publicProfiles/alice"), pp()), false);
const bk = (extra = {}) => ({ data: { vitacore_period_logs: "[]" }, updatedAt: 1, version: 1, ...extra });
await t("Kendi yedeğini yazar", () => setDoc(doc(db("bob"), "users/bob/backup/local"), bk()), true);
await t("Kendi yedeğini okur", async () => { await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "users/bob/backup/local"), bk())); return import("firebase/firestore").then(m => m.getDoc(doc(db("bob"), "users/bob/backup/local"))); }, true);
await t("Başkasının yedeği okunamaz", async () => { await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "users/alice/backup/local"), bk())); return import("firebase/firestore").then(m => m.getDoc(doc(db("bob"), "users/alice/backup/local"))); }, false);
await t("Başkasının yedeği yazılamaz", () => setDoc(doc(db("bob"), "users/alice/backup/local"), bk()), false);
await t("Başka isimli yedek belgesi açılamaz", () => setDoc(doc(db("bob"), "users/bob/backup/other"), bk()), false);
await t("Yedeğe fazla alan eklenemez", () => setDoc(doc(db("bob"), "users/bob/backup/local"), bk({ email: "x" })), false);
// ─── Premium ───
const seedCode = (extra = {}) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "inviteCodes/KOD123abc"), { days: 30, maxUses: 2, uses: 0, ...extra }));
const redeem = (u, code = "KOD123abc", days = 30, extra = {}) => { const f = db(u); const b = writeBatch(f);
  b.update(doc(f, `inviteCodes/${code}`), { uses: increment(1) });
  b.set(doc(f, `inviteCodes/${code}/redemptions/${u}`), { at: serverTimestamp() });
  b.set(doc(f, `entitlements/${u}`), { plan: "invite", startedAt: serverTimestamp(), days, trialUsed: false, code, ...extra });
  return b.commit(); };
const trial = (u, extra = {}) => setDoc(doc(db(u), `entitlements/${u}`), { plan: "trial", startedAt: serverTimestamp(), days: 14, trialUsed: true, ...extra });
await t("Ücretsiz deneme başlatılamaz", () => trial("bob"), false);
await t("Davet kodu kaydı kodsuz yazılamaz", () => setDoc(doc(db("bob"), "entitlements/bob"), { plan: "invite", startedAt: serverTimestamp(), days: 30, trialUsed: false }), false);
await t("Deneme ikinci kez başlatılamaz", async () => { await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "entitlements/bob"), { plan: "trial", startedAt: new Date(), days: 14, trialUsed: true })); return trial("bob"); }, false);
await t("Deneme 365 gün yapılamaz", () => trial("bob", { days: 365 }), false);
await t("Kendine premium verilemez", () => setDoc(doc(db("bob"), "entitlements/bob"), { plan: "premium", startedAt: serverTimestamp(), days: 365, trialUsed: true }), false);
await t("Başkasına deneme başlatılamaz", () => setDoc(doc(db("bob"), "entitlements/alice"), { plan: "trial", startedAt: serverTimestamp(), days: 14, trialUsed: true }), false);
await t("Başkasının premium bilgisi okunamaz", async () => { await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "entitlements/alice"), { plan: "premium", days: 365 })); return import("firebase/firestore").then(m => m.getDoc(doc(db("bob"), "entitlements/alice"))); }, false);
await t("Davet kodu kullanılır", async () => { await seedCode(); return redeem("bob"); }, true);
await t("Davet kodu süresi uydurulamaz", async () => { await seedCode(); return redeem("bob", "KOD123abc", 999); }, false);
await t("Kod kullanımı düşülmeden premium alınamaz", async () => { await seedCode(); const f = db("bob"); const b = writeBatch(f);
  b.set(doc(f, "inviteCodes/KOD123abc/redemptions/bob"), { at: serverTimestamp() });
  b.set(doc(f, "entitlements/bob"), { plan: "invite", startedAt: serverTimestamp(), days: 30, trialUsed: false, code: "KOD123abc" }); return b.commit(); }, false);
await t("Aynı kod iki kez kullanılamaz", async () => { await seedCode({ uses: 1 }); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "inviteCodes/KOD123abc/redemptions/bob"), { at: new Date() })); return redeem("bob"); }, false);
await t("Kullanım sınırı dolan kod kullanılamaz", async () => { await seedCode({ uses: 2 }); return redeem("bob"); }, false);
await t("Olmayan kod kullanılamaz", () => redeem("bob", "YOKBOYLEKOD"), false);
await t("Deneme sonrası davet kodu kullanılır", async () => { await seedCode(); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "entitlements/bob"), { plan: "trial", startedAt: new Date(), days: 14, trialUsed: true })); return redeem("bob", "KOD123abc", 30, { trialUsed: true }); }, true);
await t("Davetle deneme hakkı sıfırlanamaz", async () => { await seedCode(); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "entitlements/bob"), { plan: "trial", startedAt: new Date(), days: 14, trialUsed: true })); return redeem("bob"); }, false);
await t("Ücretli plan davetle ezilemez", async () => { await seedCode(); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "entitlements/bob"), { plan: "premium", startedAt: new Date(), days: 365, trialUsed: true })); return redeem("bob", "KOD123abc", 30, { trialUsed: true }); }, false);
await t("Kod listesi okunamaz", () => import("firebase/firestore").then(m => m.getDocs(collection(db("bob"), "inviteCodes"))), false);
await t("Kod oluşturulamaz", () => setDoc(doc(db("bob"), "inviteCodes/BENIMKOD1"), { days: 999, maxUses: 999, uses: 0 }), false);
// ─── Anlık bildirim belirteci ───
const tok = (u, owner = u, extra = {}) => setDoc(doc(db(u), `pushTokens/${owner}`), { token: "fcm-abc", platform: "android", updatedAt: serverTimestamp(), ...extra });
const getD = (u, path) => import("firebase/firestore").then(m => m.getDoc(doc(db(u), path)));
await t("Kendi bildirim belirteci yazılır", () => tok("bob"), true);
await t("Başkasının belirteci yazılamaz", () => tok("bob", "alice"), false);
await t("Başkasının belirteci okunamaz", async () => { await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "pushTokens/alice"), { token: "x", platform: "android" })); return getD("bob", "pushTokens/alice"); }, false);
await t("Belirtece fazladan alan eklenemez", () => tok("bob", "bob", { admin: true }), false);
await t("Aşırı uzun belirteç yazılamaz", () => tok("bob", "bob", { token: "x".repeat(2000) }), false);
await t("Bildirim dili tr/en olabilir", () => tok("bob", "bob", { lang: "en" }), true);
await t("Bildirim dili başka değer olamaz", () => tok("bob", "bob", { lang: "<b>xx</b>" }), false);
await t("Bildirim dili metin olmalı", () => tok("bob", "bob", { lang: { a: 1 } }), false);
await t("Kendi belirteci silinir", async () => { await tok("bob"); return import("firebase/firestore").then(m => m.deleteDoc(doc(db("bob"), "pushTokens/bob"))); }, true);
await t("Bildirim kayıtları (pushSent) istemciye kapalı", () => setDoc(doc(db("bob"), "pushSent/fr_bob_alice_2026-12-06"), { at: serverTimestamp() }), false);
// ─── Yönetici ───
const adb = (u = "boss", verified = true, provider = "google.com") => env.authenticatedContext(u, { email_verified: verified, firebase: { sign_in_provider: provider } }).firestore();
const mkAdmin = (u = "boss") => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `admins/${u}`), { at: new Date() }));
const fs = await import("firebase/firestore");
const seedEnt = (data) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "entitlements/bob"), data));
const trialEnt = { plan: "trial", startedAt: new Date(), days: 14, trialUsed: true };
const grant = (f, uid = "bob", extra = {}) => setDoc(doc(f, `entitlements/${uid}`), { plan: "premium", startedAt: serverTimestamp(), days: 30, trialUsed: false, grantedBy: "boss", ...extra });
const newCode = (f, id = "ABCDEFGHJK", extra = {}) => setDoc(doc(f, `inviteCodes/${id}`), { days: 30, maxUses: 5, uses: 0, createdAt: serverTimestamp(), ...extra });
await t("Kullanıcı kendini yönetici yapamaz", () => setDoc(doc(db("bob"), "admins/bob"), { at: serverTimestamp() }), false);
await t("Yönetici listesi okunamaz", () => fs.getDocs(collection(db("bob"), "admins")), false);
await t("Kendi yöneticilik belgesine bakılabilir", () => fs.getDoc(doc(db("bob"), "admins/bob")), true);
await t("Başkasının yöneticilik belgesine bakılamaz", () => fs.getDoc(doc(db("bob"), "admins/boss")), false);
await t("Yönetici olmayan premium veremez", () => grant(adb("bob"), "bob", { grantedBy: "bob" }), false);
await t("Yönetici olmayan hak listesini okuyamaz", () => fs.getDocs(collection(adb("bob"), "entitlements")), false);
await t("Yönetici olmayan hata raporlarını okuyamaz", () => fs.getDocs(collection(adb("bob"), "clientErrors")), false);
await t("Yönetici olmayan hata raporunu silemez", async () => { const r = await addDoc(collection(db("bob"), "clientErrors"), errDoc()); return fs.deleteDoc(r); }, false);
await t("Yönetici olmayan kod listesini okuyamaz", () => fs.getDocs(collection(adb("bob"), "inviteCodes")), false);
await t("Yönetici olmayan başkasının tarifini silemez", () => fs.deleteDoc(doc(adb("bob"), "recipes/r1")), false);
await t("Yönetici premium verir", async () => { await mkAdmin(); return grant(adb()); }, true);
await t("E-postası doğrulanmamış yönetici premium veremez", async () => { await mkAdmin(); return grant(adb("boss", false)); }, false);
await t("Şifreyle giriş yapmış yönetici premium veremez", async () => { await mkAdmin(); return grant(adb("boss", true, "password")); }, false);
await t("Şifreyle giriş yapmış yönetici hata raporlarını okuyamaz", async () => { await mkAdmin(); return fs.getDocs(collection(adb("boss", true, "password"), "clientErrors")); }, false);
await t("Yönetici başkası adına (grantedBy) yazamaz", async () => { await mkAdmin(); return grant(adb(), "bob", { grantedBy: "alice" }); }, false);
await t("Yönetici fazladan alan yazamaz", async () => { await mkAdmin(); return grant(adb(), "bob", { admin: true }); }, false);
await t("Yönetici 400 günden uzun veremez", async () => { await mkAdmin(); return grant(adb(), "bob", { days: 5000 }); }, false);
await t("Yönetici deneme hakkını sıfırlayamaz", async () => { await mkAdmin(); await seedEnt(trialEnt); return grant(adb()); }, false);
await t("Yönetici premiumu geri alır (days 0)", async () => { await mkAdmin(); await seedEnt(trialEnt); return grant(adb(), "bob", { days: 0, trialUsed: true }); }, true);
await t("Yönetici hak belgesini silemez", async () => { await mkAdmin(); await seedEnt(trialEnt); return fs.deleteDoc(doc(adb(), "entitlements/bob")); }, false);
await t("Yönetici hak listesini okur", async () => { await mkAdmin(); return fs.getDocs(collection(adb(), "entitlements")); }, true);
await t("Yönetici davet kodu oluşturur", async () => { await mkAdmin(); return newCode(adb()); }, true);
await t("Yönetici kısa (tahmin edilebilir) kod oluşturamaz", async () => { await mkAdmin(); return newCode(adb(), "KISA1"); }, false);
await t("Yönetici kullanılmış görünen kod oluşturamaz", async () => { await mkAdmin(); return newCode(adb(), "ABCDEFGHJK", { uses: 3 }); }, false);
await t("Yönetici kodları listeler ve siler", async () => { await mkAdmin(); await newCode(adb()); await fs.getDocs(collection(adb(), "inviteCodes")); return fs.deleteDoc(doc(adb(), "inviteCodes/ABCDEFGHJK")); }, true);
await t("Yönetici hata raporlarını okur ve siler", async () => { await mkAdmin(); const r = await addDoc(collection(db("bob"), "clientErrors"), errDoc()); await fs.getDocs(collection(adb(), "clientErrors")); return fs.deleteDoc(doc(adb(), r.path)); }, true);
await t("Yönetici yorum silebilir (sayaçla)", async () => { await mkAdmin(); const f = adb(); const b = writeBatch(f);
  b.delete(doc(f, "recipes/r1/comments/c1")); b.update(doc(f, "recipes/r1"), { comments: increment(-1), lastCommentId: "c1" }); return b.commit(); }, true);
await t("Yönetici tarif silebilir", async () => { await mkAdmin(); return fs.deleteDoc(doc(adb(), "recipes/r1")); }, true);
for (const n of [25, 200]) await t(`Yönetici ${n} yorumu tek işlemde, sonra tarifi siler`, async () => { await mkAdmin();
  await env.withSecurityRulesDisabled(async (c) => { const b = writeBatch(c.firestore()); for (let i = 0; i < n; i++) b.set(doc(c.firestore(), `recipes/r1/comments/k${i}`), { authorId: "x", author: "X", text: "t", createdAt: new Date() }); await b.commit(); });
  const f = adb(); const s = await fs.getDocs(collection(f, "recipes/r1/comments")); const b = writeBatch(f); s.docs.forEach(d => b.delete(d.ref)); await b.commit();
  return fs.deleteDoc(doc(f, "recipes/r1")); }, true);
await t("Yapay zekâ kotası (aiUsage) istemciye kapalı: yazılamaz", () => setDoc(doc(db("bob"), "aiUsage/bob_2026-12-07"), { count: 0 }), false);
await t("Yapay zekâ kotası (aiUsage) istemciye kapalı: okunamaz", () => fs.getDoc(doc(db("bob"), "aiUsage/bob_2026-12-07")), false);
await t("Yapay zekâ kotası yönetici için de kapalı", async () => { await mkAdmin(); return fs.getDoc(doc(adb(), "aiUsage/bob_2026-12-07")); }, false);
await t("Yönetici başkasının tarifini düzenleyemez", async () => { await mkAdmin(); return updateDoc(doc(adb(), "recipes/r1"), { title: "x" }); }, false);
await t("Yönetici sağlık verisini okuyamaz", async () => { await mkAdmin(); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "users/bob"), { uid: "bob", email: "b@b.c", weight: 80 })); return fs.getDoc(doc(adb(), "users/bob")); }, false);
await t("Yönetici bildirim belirteçlerini okuyamaz", async () => { await mkAdmin(); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "pushTokens/bob"), { token: "x", platform: "android" })); return fs.getDoc(doc(adb(), "pushTokens/bob")); }, false);
await t("Yönetici kendine yeni yönetici ekleyemez", async () => { await mkAdmin(); return setDoc(doc(adb(), "admins/alice"), { at: serverTimestamp() }); }, false);
console.log(`\n${pass} geçti, ${fail} kaldı`);
await env.cleanup();
process.exit(fail ? 1 : 0);
