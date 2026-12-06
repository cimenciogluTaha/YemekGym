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
const addComment = (u, id, data = {}, counter = true) => {
  const f = db(u); const b = writeBatch(f);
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
await t("Sayaç +5 yapılamaz", () => { const f=db("bob"); const b=writeBatch(f); b.set(doc(f,"recipes/r1/comments/c3"),{authorId:"bob",author:"X",text:"s",createdAt:serverTimestamp()}); b.update(doc(f,"recipes/r1"),{comments:increment(5),lastCommentId:"c3"}); return b.commit(); }, false);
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
await t("Normal tarif oluşturulur", () => setDoc(doc(db("bob"), "recipes/r2"), { authorId: "bob", title: "T", description: "D", likes: 0, likedBy: [], comments: 0, commentsList: [], createdAt: serverTimestamp() }), true);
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
await t("Düello başlatılır", () => setDoc(doc(db("bob"), "duels/d2"), duel()), true);
await t("Puanlı düello başlatılamaz", () => setDoc(doc(db("bob"), "duels/d2"), duel({ challengerScore: 999 })), false);
await t("Başkası adına düello başlatılamaz", () => setDoc(doc(db("bob"), "duels/d2"), duel({ challengerId: "carol" })), false);
await t("Düello puanı elle değiştirilemez", async () => { await seedDuel(); return updateDoc(doc(db("alice"), "duels/d1"), { challengedScore: 500 }); }, false);
await t("Düello tarafları değiştirilemez", async () => { await seedDuel(); return updateDoc(doc(db("alice"), "duels/d1"), { challengerId: "carol" }); }, false);
await t("Düello bitirilebilir", async () => { await seedDuel(); return updateDoc(doc(db("alice"), "duels/d1"), { status: "finished" }); }, true);
await t("Yabancı düelloyu göremez", async () => { await seedDuel(); return import("firebase/firestore").then(m => m.getDoc(doc(db("carol"), "duels/d1"))); }, false);
await t("Arkadaşlık isteği gönderilir", () => setDoc(doc(db("bob"), "friendRequests/f1"), { senderId: "bob", receiverId: "alice", status: "pending", createdAt: serverTimestamp() }), true);
await t("Kabul edilmiş istek uydurulamaz", () => setDoc(doc(db("bob"), "friendRequests/f1"), { senderId: "bob", receiverId: "alice", status: "accepted" }), false);
await t("İsteğe fazla alan eklenemez", () => setDoc(doc(db("bob"), "friendRequests/f1"), { senderId: "bob", receiverId: "alice", status: "pending", note: "x".repeat(5000) }), false);
const bk = (extra = {}) => ({ data: { vitacore_period_logs: "[]" }, updatedAt: 1, version: 1, ...extra });
await t("Kendi yedeğini yazar", () => setDoc(doc(db("bob"), "users/bob/backup/local"), bk()), true);
await t("Kendi yedeğini okur", async () => { await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "users/bob/backup/local"), bk())); return import("firebase/firestore").then(m => m.getDoc(doc(db("bob"), "users/bob/backup/local"))); }, true);
await t("Başkasının yedeği okunamaz", async () => { await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "users/alice/backup/local"), bk())); return import("firebase/firestore").then(m => m.getDoc(doc(db("bob"), "users/alice/backup/local"))); }, false);
await t("Başkasının yedeği yazılamaz", () => setDoc(doc(db("bob"), "users/alice/backup/local"), bk()), false);
await t("Başka isimli yedek belgesi açılamaz", () => setDoc(doc(db("bob"), "users/bob/backup/other"), bk()), false);
await t("Yedeğe fazla alan eklenemez", () => setDoc(doc(db("bob"), "users/bob/backup/local"), bk({ email: "x" })), false);
console.log(`\n${pass} geçti, ${fail} kaldı`);
await env.cleanup();
process.exit(fail ? 1 : 0);
