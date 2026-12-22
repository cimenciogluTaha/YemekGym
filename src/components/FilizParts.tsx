// Filiz'in evreye göre yaprakları ve rozetle açılan kıyafetleri (140×146 çizim alanı).
// Yapraklar tools/filiz-kareleri.py içinde de aynıdır (bildirim ve widget resimleri): biri değişirse diğeri de.
import type { Outfit } from '../utils/filizCore';

const Pair = () => (
  <>
    <path d="M70 25C52 27 41 18 39 3c17-2 30 6 31 22z" fill="#12B77A" />
    <path d="M71 23C72 10 82 2 98 4c0 14-11 22-27 19z" fill="#4BE6A4" />
  </>
);

export function Leaves({ stage }: { stage: number }) {
  return (
    <>
      <path d={stage > 3 ? 'M70 42C69 32 69 22 71 8' : 'M70 42C69 32 69 27 71 20'} stroke="#0B8A5B" strokeWidth="5" strokeLinecap="round" fill="none" />
      {stage === 1 ? <g transform="translate(70 34) scale(.6) translate(-70 -24)"><Pair /></g> : <Pair />}
      {stage >= 3 && <><path d="M70 37C58 40 48 35 45 25c12-2 22 3 25 12z" fill="#0FA36C" /><path d="M71 36c3-9 12-14 24-12-3 10-12 15-24 12z" fill="#2FD795" /></>}
      {stage === 4 && <><path d="M71 11c-7-3-9-11 0-20 9 9 7 17 0 20z" fill="#FF8FB3" /><path d="M71 12c-6 0-8-4-8-8 4 1 6 3 8 5 2-2 4-4 8-5 0 4-2 8-8 8z" fill="#0B8A5B" /></>}
      {stage >= 5 && (
        <>
          {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="71" cy="-5" rx="5.5" ry="7.5" fill="#FF8FB3" transform={`rotate(${a} 71 4)`} />)}
          <circle cx="71" cy="4" r="5.5" fill="#FFD54A" />
        </>
      )}
    </>
  );
}

export function OutfitArt({ id }: { id: Outfit }) {
  switch (id) {
    case 'papyon': return <><path d="M70 110 52 101v18zM70 110l18-9v18z" fill="#FF5D73" strokeLinejoin="round" stroke="#FF5D73" strokeWidth="3" /><circle cx="70" cy="110" r="5" fill="#C9304A" /></>;
    case 'gozluk': return <><path d="M29 69h82" stroke="#3E5873" strokeWidth="5" /><path d="M38 68h29v9c0 9-6 14-14 14s-15-5-15-14zM73 68h29v9c0 9-7 14-15 14s-14-5-14-14z" fill="#13202F" stroke="#3E5873" strokeWidth="2.5" /><path d="M45 73l7 0-7 9zM80 73h7l-7 9z" fill="#5A6B7E" /></>;
    case 'kasket': return <><path d="M31 60c3-17 19-28 39-28s36 11 39 28c-24-7-54-7-78 0z" fill="#FF7A45" /><path d="M82 53c18 0 36 4 44 13-15 1-31-1-45-6z" fill="#D9531E" /><circle cx="70" cy="33" r="4" fill="#D9531E" /></>;
    case 'snorkel': return <><path d="M116 92c8 0 9-6 9-14V28" stroke="#FFC22E" strokeWidth="7" strokeLinecap="round" fill="none" /><path d="M125 40V28" stroke="#FF5D73" strokeWidth="7" strokeLinecap="round" /><rect x="35" y="59" width="70" height="32" rx="14" fill="#7FD4FF" fillOpacity=".28" stroke="#FFC22E" strokeWidth="5" /></>;
    case 'asci': return <><path d="M44 47c-13-3-14-20 0-23 4-10 17-12 26-5 9-7 22-5 26 5 14 3 13 20 0 23z" fill="#fff" /><path d="M43 45h54v12c-17-6-37-6-54 0z" fill="#DDE5EE" /></>;
    case 'madalya': return <><path d="M55 97l12 16M85 97l-12 16" stroke="#FF5D73" strokeWidth="7" strokeLinecap="round" /><circle cx="70" cy="119" r="10" fill="#FFC22E" stroke="#D99A00" strokeWidth="2.5" /><path d="M70 113l2 4 4 .5-3 3 .8 4.300-3.800-2-3.800 2 .8-4.300-3-3 4-.5z" fill="#fff" /></>;
    case 'tac': return <><path d="M42 50 38 24l17 13 15-17 15 17 17-13-4 26c-17-6-39-6-56 0z" fill="#FFC22E" stroke="#D99A00" strokeWidth="2.5" strokeLinejoin="round" /><circle cx="70" cy="38" r="3.500" fill="#FF5D73" /></>;
  }
}
