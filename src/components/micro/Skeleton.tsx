// Yüklenirken içeriğin gri taslağı: dönen simgeden daha kısa bekleme hissi verir.
export default function Skeleton({ lines = 3, label = 'Hazırlanıyor' }: { lines?: number; label?: string }) {
  return (
    <div className="skel space-y-2" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="skel-bar h-4 w-2/3" aria-hidden />
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skel-bar h-3" style={{ width: `${92 - i * 14}%` }} aria-hidden />
      ))}
    </div>
  );
}
