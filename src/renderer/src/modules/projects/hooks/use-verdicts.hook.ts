import type { PullVerdict } from '../../../../../shared/schemas/metrics.schema';
import { useWording } from './use-wording.hook';

/** As cores de estado dos gráficos (as do Dot e da Proportion). */
type Tone = 'positive' | 'violet' | 'info' | 'amber' | 'accent' | 'danger' | 'idle' | 'track';

/** A cor de cada desfecho, a mesma no PR, na legenda e nos gráficos. */
const TONES: Readonly<Record<PullVerdict, Tone>> = {
  accepted: 'positive',
  observing: 'violet',
  open: 'info',
  'needs-review': 'amber',
  fixed: 'accent',
  reverted: 'danger',
  closed: 'idle',
  'no-pr': 'track',
};

/** Os desfechos na ordem das barras e da legenda: do que deu certo ao que não chegou a ter PR. */
const ORDER: readonly PullVerdict[] = [
  'accepted',
  'observing',
  'open',
  'needs-review',
  'fixed',
  'reverted',
  'closed',
  'no-pr',
];

export interface Verdicts {
  readonly order: readonly PullVerdict[];
  readonly label: (verdict: PullVerdict) => string;
  readonly tone: (verdict: PullVerdict) => Tone;
}

/** Como cada desfecho de PR aparece: o nome no idioma do app e a cor. */
export function useVerdicts(): Verdicts {
  const { metrics } = useWording();
  return {
    order: ORDER,
    label: (verdict) => metrics.verdicts[verdict],
    tone: (verdict) => TONES[verdict],
  };
}
