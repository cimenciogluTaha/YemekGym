/**
 * Başkasının yazdığı tarif/yorum ekrana verilmeden önce sadeleştirilir: değiştirilmiş bir istemcinin
 * yazdığı eksik ya da yanlış türde alan (ör. metin yerine nesne) akışı herkeste çökertemesin.
 */
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const strs = (v: unknown, n: number, max: number): string[] =>
  (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string').slice(0, n).map((x) => x.slice(0, max));
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function safeComment(id: string, d: any) {
  return { ...(d && typeof d === 'object' ? d : {}), id, authorId: str(d?.authorId, 128), author: str(d?.author, 60) || 'Kullanıcı', text: str(d?.text, 1000) };
}

export function safePost(id: string, d: any) {
  const author = str(d?.author, 100) || 'Kullanıcı';
  return {
    id, author,
    authorId: str(d?.authorId, 128),
    authorAvatar: str(d?.authorAvatar, 4) || author.charAt(0),
    title: str(d?.title, 200),
    description: str(d?.description, 5000),
    macros: str(d?.macros, 200),
    likes: num(d?.likes),
    likedBy: strs(d?.likedBy, 100_000, 128),
    comments: num(d?.comments),
    tags: strs(d?.tags, 5, 30),
    // Eski gömülü yorumlar: silme kuralı öğenin aslını istediği için alanlar korunur, yalnızca bozuk olanlar atılır
    commentsList: (Array.isArray(d?.commentsList) ? d.commentsList : []).filter((c: any) => c && typeof c === 'object' && typeof c.author === 'string' && typeof c.text === 'string'),
    createdAt: d?.createdAt ?? null,
  };
}
