import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import { LOCAL_MACHINE, type MachineView } from '../../../../../shared/schemas/remote.schema';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** Onde a máquina em foco fica guardada neste aparelho (o id dela). */
const KEY = 'verbo-ade.machine';

/** De quanto em quanto tempo as máquinas são lidas de novo (o uso de cada uma), em milissegundos. */
const EVERY = 2000;

/**
 * Uma máquina como a faixa, a barra e as Configurações a mostram: sem o uso, que muda a cada leitura
 * (ele vai pelos medidores, só para quem o desenha), e sem o foco, que é o desta interface.
 */
export type Machine = Omit<MachineView, 'usage' | 'focused'>;

/** O que a árvore de uma máquina faz ao montar: escolher um contexto dela, ou abrir uma pasta nela. */
type Entry = { readonly kind: 'context'; readonly key: string } | { readonly kind: 'open' };

/**
 * O uso de cada máquina (pelo id; `null`, sem leitura), fora do estado do React: só quem assina (a
 * barra de status) redesenha a cada leitura.
 */
export interface Gauges {
  readonly subscribe: (listener: () => void) => () => void;
  readonly read: () => ReadonlyMap<string, MachineUsage | null>;
}

export interface Fleet {
  /**
   * `loading`, antes da primeira leitura; `unavailable`, quando ninguém diz as máquinas (o modo web,
   * sem o processo principal): aí só existe a local.
   */
  readonly status: 'loading' | 'ready' | 'unavailable';
  /** Todas as máquinas, a local primeiro (nenhuma enquanto não chegam). */
  readonly list: readonly Machine[];
  /** Há máquinas remotas ligadas: a faixa e a barra passam a mostrar uma por uma. */
  readonly several: boolean;
  /**
   * A máquina em foco: a que recebe as chamadas da interface e cuja árvore está montada. `undefined`
   * enquanto o foco troca (nada dela pode estar na tela).
   */
  readonly focused: string | undefined;
  /** O que a árvore da máquina em foco faz ao montar, quando o foco veio com um pedido. */
  readonly entry: Entry | undefined;
  readonly gauges: Gauges;
  /** Troca a máquina em foco (a mesma, nada muda); `entry` diz o que fazer ao chegar nela. */
  readonly focus: (machine: string, entry?: Entry) => void;
  /** Lê as máquinas de novo, agora (depois de ligar ou tirar uma). */
  readonly reload: () => void;
}

interface Focus {
  readonly machine: string;
  /** O processo principal já aponta para ela: a árvore dela pode montar. */
  readonly ready: boolean;
  readonly entry: Entry | undefined;
  /**
   * A máquina que a pessoa queria e ainda não existe para o processo principal (ao abrir o app, antes
   * de ele ler a lista): enquanto ela não aparece, fica a local, sem esquecer a guardada.
   */
  readonly wish: string | undefined;
}

interface Overview {
  readonly status: Fleet['status'];
  readonly list: readonly Machine[];
}

/** Os medidores e como pôr neles uma leitura nova. */
interface Meter extends Gauges {
  readonly put: (machines: readonly MachineView[]) => void;
}

/** Os medidores de uma interface: avisam quem assina só quando o uso de alguma máquina muda. */
function meterOf(): Meter {
  const listeners = new Set<() => void>();
  let usage: ReadonlyMap<string, MachineUsage | null> = new Map();
  let written = '[]';
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    read: () => usage,
    put: (machines) => {
      const entries = machines.map((machine) => [machine.id, machine.usage] as const);
      const next = JSON.stringify(entries);
      if (next === written) return;
      written = next;
      usage = new Map(entries);
      listeners.forEach((listener) => listener());
    },
  };
}

/** As máquinas sem o que muda a cada leitura. */
function plainOf(machines: readonly MachineView[]): readonly Machine[] {
  return machines.map(({ usage: _usage, focused: _focused, ...machine }) => machine);
}

/** A leitura nova das máquinas: a mesma de antes, se nada do que se mostra mudou. */
function overviewOf(last: Overview, machines: readonly MachineView[]): Overview {
  const list = plainOf(machines);
  const same = last.status === 'ready' && JSON.stringify(last.list) === JSON.stringify(list);
  return same ? last : { status: 'ready', list };
}

/** A máquina guardada neste aparelho: a local começa pronta (o processo principal nasce nela). */
function remembered(): Focus {
  const machine = localStorage.getItem(KEY) ?? LOCAL_MACHINE;
  return { machine, ready: machine === LOCAL_MACHINE, entry: undefined, wish: undefined };
}

/** De volta à máquina local, ainda por confirmar; `wish`, a que fica esperada. */
function homeOf(wish?: string): Focus {
  return { machine: LOCAL_MACHINE, ready: false, entry: undefined, wish };
}

/**
 * O foco diante de uma leitura das máquinas: a esperada que apareceu entra no lugar da local; a em
 * foco que saiu da lista dá lugar à local (esperada, se ainda nem tinha montado: a lista pode ser a
 * de antes de o processo principal ler as máquinas).
 */
function settledOf(current: Focus, ids: readonly string[]): Focus {
  const { machine, wish } = current;
  if (wish !== undefined && machine === LOCAL_MACHINE && ids.includes(wish))
    return { machine: wish, ready: false, entry: undefined, wish: undefined };
  // A local nunca dá lugar a ninguém: mesmo fora da lista, é nela que o app fica.
  if (machine === LOCAL_MACHINE || ids.includes(machine)) return current;
  return homeOf(current.ready ? undefined : machine);
}

/**
 * Diz ao processo principal qual é a máquina em foco e, quando ele confirma, deixa a árvore dela
 * montar. Uma máquina que ele recusa dá lugar à local, que monta mesmo sem resposta (o modo web): o
 * app nunca fica sem árvore. A recusada fica esperada só se a lista ainda não a mostrava (`known`):
 * uma que está na lista e mesmo assim é recusada não é tentada de novo. A em foco é guardada neste
 * aparelho quando monta, menos a local que só está no lugar de uma esperada.
 */
function useFocus(known: {
  readonly current: readonly string[];
}): readonly [Focus, Dispatch<SetStateAction<Focus>>] {
  const [focus, setFocus] = useState(remembered);
  const { machine, ready, wish } = focus;
  useEffect(() => {
    let stale = false;
    void window.verbo.remotes
      .focus({ machine })
      .then((answer) => answer.ok)
      .catch(() => false)
      .then((taken) => {
        if (stale) return;
        if (!taken && machine !== LOCAL_MACHINE)
          return setFocus(homeOf(known.current.includes(machine) ? undefined : machine));
        setFocus((current) =>
          current.machine === machine && !current.ready ? { ...current, ready: true } : current,
        );
      });
    return () => {
      stale = true;
    };
  }, [machine, known]);
  useEffect(() => {
    if (ready && wish === undefined) localStorage.setItem(KEY, machine);
  }, [machine, ready, wish]);
  return [focus, setFocus];
}

/**
 * As máquinas desta interface (a local e as remotas) e a em foco. Lê o `overview` ao abrir, a cada
 * `remotes:changed` e por amostragem (o uso de cada uma é uma medida de fora do app), num pedido só
 * para todas; o uso vai para os medidores, e o resto só muda o estado quando muda de verdade. O foco
 * é lembrado neste aparelho e reaplicado ao abrir. Ao trocar, primeiro a árvore da máquina de antes
 * sai da tela (`focused` fica `undefined`), depois o processo principal troca, e só então a da nova
 * monta: o que uma mostra nunca vaza para a outra. Uma máquina em foco que sai da lista dá lugar à
 * local.
 */
export function useFleet(every = EVERY): Fleet {
  const [overview, setOverview] = useState<Overview>({ status: 'loading', list: [] });
  /** Os ids da última leitura das máquinas (nenhum, antes dela). */
  const known = useRef<readonly string[]>([]);
  const [focus, setFocus] = useFocus(known);
  const [meter] = useState(meterOf);
  /** A vez de cada leitura pedida, e a da última que valeu. */
  const turn = useRef(0);
  const applied = useRef(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const read = useCallback(() => {
    turn.current += 1;
    const mine = turn.current;
    void window.verbo.remotes
      .overview({})
      .then((answer) => (answer.ok ? answer.value.machines : null))
      .catch(() => null)
      .then((machines) => {
        // Uma leitura que chega depois de outra pedida mais tarde não vale: a lista seria a de antes.
        if (!live.current || mine < applied.current) return;
        applied.current = mine;
        if (machines === null)
          return setOverview((last) =>
            last.status === 'loading' ? { status: 'unavailable', list: [] } : last,
          );
        const ids = machines.map((one) => one.id);
        known.current = ids;
        meter.put(machines);
        setOverview((last) => overviewOf(last, machines));
        setFocus((current) => settledOf(current, ids));
      });
  }, [meter, setFocus]);
  useEffect(() => window.verbo.on(remotesEvents.changed.channel, read), [read]);
  useSample(read, every);
  const choose = useCallback(
    (machine: string, entry?: Entry) =>
      setFocus((current) =>
        current.machine === machine ? current : { machine, ready: false, entry, wish: undefined },
      ),
    [setFocus],
  );
  return {
    status: overview.status,
    list: overview.list,
    several: overview.list.some((machine) => !machine.local),
    focused: focus.ready ? focus.machine : undefined,
    entry: focus.entry,
    gauges: meter,
    focus: choose,
    reload: read,
  };
}
