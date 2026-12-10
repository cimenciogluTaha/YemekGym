// Regl takvimi hesabı. Yalnızca kullanıcının girdiği tarihten; tarih yoksa tahmin de yok.

export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export type CycleState =
  | { status: 'unset' }
  /** Beklenen tarih geçti: yeni başlangıç girilene kadar evre söylenmez */
  | { status: 'late'; daysLate: number; expected: Date }
  | { status: 'ok'; day: number; phase: CyclePhase; next: Date; ovulation: Date };

const DAY = 86_400_000;

export function cycleState(last: string, cycleLength: number, periodLength: number, now = new Date()): CycleState {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(last);
  if (!m || !(cycleLength >= 20 && cycleLength <= 45)) return { status: 'unset' };
  const at = (n: number) => new Date(+m[1], +m[2] - 1, +m[3] + n);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const passed = Math.round((today.getTime() - at(0).getTime()) / DAY);
  if (!Number.isFinite(passed) || passed < 0) return { status: 'unset' };
  if (passed >= cycleLength) return { status: 'late', daysLate: passed - cycleLength, expected: at(cycleLength) };
  const day = passed + 1;
  // Yumurtlama, bir sonraki regl başlangıcından yaklaşık 14 gün öncedir
  const ov = cycleLength - 14;
  const phase: CyclePhase = day <= periodLength ? 'menstrual' : day < ov ? 'follicular' : day <= ov + 2 ? 'ovulation' : 'luteal';
  return { status: 'ok', day, phase, next: at(cycleLength), ovulation: at(ov) };
}
