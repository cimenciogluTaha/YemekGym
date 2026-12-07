// YemekGym'in kendi işareti: yapay zekâ asistanı başlıklarında genel "parıltı" simgesi yerine kullanılır.
export default function BrandMark({ className = 'w-5 h-5' }: { className?: string }) {
  return <img src="/logo-192.png" alt="" aria-hidden draggable={false} className={`${className} rounded-full object-cover shrink-0`} />;
}
