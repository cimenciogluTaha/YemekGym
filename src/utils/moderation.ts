// Topluluk: şikâyet et ve engelle (App Store 1.2 ve Google Play kullanıcı içeriği şartı).
// Şikâyet Firestore'a gider ve yönetici panelinde görünür. Engelleme kişiye özeldir: engellenen kişi bunu öğrenmez,
// içerikleri yalnızca engelleyenin ekranından kalkar (cihazda + bulut yedeğinde tutulur).
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { markRate, stampRate } from './rateLimit';

export const REPORT_REASONS = [
  { id: 'spam', label: 'Spam ya da reklam' },
  { id: 'hakaret', label: 'Hakaret, nefret ya da taciz' },
  { id: 'uygunsuz', label: 'Cinsel ya da uygunsuz içerik' },
  { id: 'zararli', label: 'Sağlığa zararlı öneri' },
  { id: 'diger', label: 'Başka bir sorun' },
] as const;
export type ReportReason = typeof REPORT_REASONS[number]['id'];

export async function reportContent(uid: string, recipeId: string, commentId: string, reason: ReportReason): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'reports', `${uid}_${recipeId}_${commentId}`), { reporterId: uid, recipeId, commentId, reason, createdAt: serverTimestamp() });
  stampRate(batch, uid, 'reportAt');
  await batch.commit();
  markRate('reportAt');
}

export { BLOCKED_KEY, HIDDEN_KEY, blockUser, hideContent, readBlocked, readHidden, unblockUser, type Blocked } from './blockList';
