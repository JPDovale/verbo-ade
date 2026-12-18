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

/** O que pesa de uma máquina no ajuste: quem ela é e o nome que o quadro dela mostra. */
interface Named {
  readonly id: string;
  readonly name: string;
}

export interface FitState {
  /** O passo de agora: o que se mostra. */
  readonly step: Step;
  /** A largura que os quadros têm para caber, em pixels (0: sem medida). */
  readonly room: number;
  /** As máquinas, pelo id e pelo nome, na ordem dos quadros. */
  readonly machines: readonly Named[];
  /** A largura natural dos quadros em cada passo já medido. */
  readonly widths: Readonly<Partial<Record<Shrinking, number>>>;
}

export type FitAction =
  /**
   * A lista de máquinas, pelo id e pelo nome, na ordem: outra sequência (uma máquina a mais, a menos,
   * renomeada ou em outro lugar) faz as larguras medidas não valerem mais; a mesma não muda nada.
   */
  | { readonly type: 'machines'; readonly machines: readonly Named[] }
  /** Uma medida: a largura que há e a natural dos quadros no passo de agora. */
  | { readonly type: 'measured'; readonly room: number; readonly width: number };

/** As duas listas têm as mesmas máquinas, com os mesmos nomes, na mesma ordem. */
function same(one: readonly Named[], other: readonly Named[]): boolean {
  return (
    one.length === other.length &&
    one.every(({ id, name }, index) => id === other[index]?.id && name === other[index]?.name)
  );
}

/**
 * A ação não muda nada: a mesma lista de máquinas, ou uma medida sem quadros (a área que sai da tela na
 * troca de máquina ainda avisa, já sem tamanho, antes de parar de medir).
 */
function idle(state: FitState, action: FitAction): boolean {
  return action.type === 'machines' ? same(state.machines, action.machines) : action.width <= 0;
}

/**
 * O passo: com mais de três máquinas, ou sem nenhum passo que caiba, o popover; sem medida, nada se
 * esconde; senão, o primeiro passo que cabe na largura que há (um passo ainda não medido é tentado).
 */
function stepOf({ room, machines, widths }: Omit<FitState, 'step'>): Step {
  if (machines.length > SHOWN) return 'crowded';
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
 * quadros no passo mostrado, e devolve o passo, na ordem nomes → máximos → disco → popover. Uma lista
 * com as mesmas máquinas, com os mesmos nomes (o que mudou foi a conexão, a sincronização da versão, o
 * foco), devolve o mesmo estado: uma largura que mudou de fato chega pela próxima medida. Uma medida
 * sem quadros (a da área que saiu da tela) também.
 */
export function fitReducer(state: FitState, action: FitAction): FitState {
  if (idle(state, action)) return state;
  const next =
    action.type === 'machines'
      ? { room: state.room, machines: action.machines, widths: {} }
      : { room: action.room, machines: state.machines, widths: widthsOf(state, action.width) };
  return { ...next, step: stepOf(next) };
}
