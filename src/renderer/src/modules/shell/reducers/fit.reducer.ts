/**
 * O quanto os quadros das máquinas mostram na barra de status: tudo (`full`); sem os nomes
 * (`nameless`); sem os máximos dos limites (`countless`); sem o disco (`diskless`); e, por fim, as
 * máquinas fora de foco no popover (`crowded`).
 */
export type Step = 'full' | 'nameless' | 'countless' | 'diskless' | 'crowded';

/** Os passos que ainda mostram todas as máquinas, na ordem em que vão encolhendo. */
const SHRINKING = ['full', 'nameless', 'countless', 'diskless'] as const;

type Shrinking = (typeof SHRINKING)[number];

/** Até quantas máquinas ganham um quadro cada; com mais, as fora de foco vão sempre para o popover. */
const SHOWN = 3;

export interface FitState {
  /** O passo de agora: o que se mostra. */
  readonly step: Step;
  /** A largura que os quadros têm para caber, em pixels (0: sem medida). */
  readonly room: number;
  /** Quantas máquinas há. */
  readonly machines: number;
  /** A largura natural dos quadros em cada passo já medido. */
  readonly widths: Readonly<Partial<Record<Shrinking, number>>>;
}

export type FitAction =
  /** As máquinas mudaram (quantas são, os nomes): as larguras medidas não valem mais. */
  | { readonly type: 'machines'; readonly count: number }
  /** Uma medida: a largura que há e a natural dos quadros no passo de agora. */
  | { readonly type: 'measured'; readonly room: number; readonly width: number };

/**
 * O passo: com mais de três máquinas, ou sem nenhum passo que caiba, o popover; sem medida, nada se
 * esconde; senão, o primeiro passo que cabe na largura que há (um passo ainda não medido é tentado).
 */
function stepOf({ room, machines, widths }: Omit<FitState, 'step'>): Step {
  if (machines > SHOWN) return 'crowded';
  if (room <= 0) return 'full';
  return SHRINKING.find((step) => (widths[step] ?? 0) <= room) ?? 'crowded';
}

/**
 * As larguras com a medida do passo de agora: quando ela muda (uma conta a mais, um limite novo), as
 * dos outros passos andam o mesmo tanto, até serem medidas de novo.
 */
function widthsOf(
  { step, widths }: FitState,
  width: number,
): Readonly<Partial<Record<Shrinking, number>>> {
  if (step === 'crowded') return widths;
  const before = widths[step];
  const moved = before === undefined ? 0 : width - before;
  const shifted = Object.fromEntries(
    SHRINKING.flatMap((known) => {
      const value = widths[known];
      return value === undefined ? [] : [[known, value + moved]];
    }),
  );
  return { ...shifted, [step]: width };
}

/**
 * O encolhimento dos quadros das máquinas na barra de status: recebe a largura que há e a natural dos
 * quadros no passo mostrado, e devolve o passo, na ordem nomes → máximos → disco → popover.
 */
export function fitReducer(state: FitState, action: FitAction): FitState {
  const next =
    action.type === 'machines'
      ? { room: state.room, machines: action.count, widths: {} }
      : { room: action.room, machines: state.machines, widths: widthsOf(state, action.width) };
  return { ...next, step: stepOf(next) };
}
