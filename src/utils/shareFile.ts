// Dosyayı paylaş ya da kaydet: telefonda paylaşım menüsü, web'de paylaşım ya da indirme.
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { toBase64 } from './pdf';

export async function shareFile(name: string, data: Uint8Array, mime: string, title: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({ path: name, data: toBase64(data), directory: Directory.Cache });
    await Share.share({ title, files: [saved.uri] });
    return;
  }
  const file = new File([data as BlobPart], name, { type: mime });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title }); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Paylaşım menüsünü kapatmak hata değildir */
export const isShareCancel = (e: any) => /cancel|abort/i.test(`${e?.name} ${e?.message}`);

/** Metni telefonun paylaşım penceresiyle paylaşır; pencere yoksa panoya kopyalar. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied'> {
  if (Capacitor.isNativePlatform()) { await Share.share({ title, text }); return 'shared'; }
  if (navigator.share) { await navigator.share({ title, text }); return 'shared'; }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
