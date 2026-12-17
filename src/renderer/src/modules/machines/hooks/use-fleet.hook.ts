import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import {
  LOCAL_MACHINE,
  type MachineAccount,
  type MachineJobs,
  type MachineView,
} from '../../../../../shared/schemas/remote.schema';
import { useSample } from '../../../shared/hooks/use-sample.hook';

/** Onde a máquina em foco fica guardada neste aparelho (o id dela). */
const KEY = 'verbo-ade.machine';

/** De quanto em quanto tempo as máquinas são lidas de novo (o uso de cada uma), em milissegundos. */
const EVERY = 2000;

/**
 * Quantas amostras o app espera, ao abrir, pela remota lembrada que ainda está conectando: a de
 * abrir e mais uma (uns dois segundos). Uma máquina sã conecta nesse tempo, e o app já abre nela;
 * passado isso, abre na local e troca depois, se a pessoa não tiver escolhido nada.
 */
const PATIENCE = 2;

/**
 * Uma máquina como a faixa, a barra e as Configurações a mostram: sem o uso, os limites e as contas,
 * que mudam a cada leitura (eles vão pelos medidores, só para quem os desenha), e sem o foco, que é
 * o desta interface.
 */
export type Machine = Omit<MachineView, 'usage' | 'focused' | 'jobs' | 'accounts'>;

/**
 * O que a árvore de uma máquina faz ao montar: escolher um contexto dela, abrir uma pasta nela, ou
 * mostrar as máquinas nas Configurações.
 */
type Entry =
  | { readonly kind: 'context'; readonly key: string }
  | { readonly kind: 'open' }
  | { readonly kind: 'manage' };

/**
 * O que os medidores dizem de uma máquina: o uso (`null`, sem leitura) e, quando já foram lidos, os
 * limites de testes e de sandboxes, com a ocupação, e as contas dela.
 */
export interface Reading {
  readonly usage: MachineUsage | null;
  readonly jobs?: MachineJobs;
  readonly accounts?: readonly MachineAccount[];
}

/**
 * O que os medidores dizem de cada máquina (pelo id), fora do estado do React: só quem assina (a
 * barra de status) redesenha a cada leitura.
 */
export interface Gauges {
  readonly subscribe: (listener: () => void) => () => void;
  readonly read: () => ReadonlyMap<string, Reading>;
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
  /**
   * A máquina para onde o foco vai, enquanto `focused` é `undefined` porque o processo principal ainda
   * não confirmou a troca: a faixa a destaca no lugar da em foco. `undefined` fora de uma troca (e na
   * espera pela remota lembrada, ao abrir: aí o foco não está indo a lugar nenhum ainda).
   */
  readonly arriving: string | undefined;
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
   * A remota lembrada neste aparelho, esperando estar conectada: ao abrir, o app fica na local e só
   * vai para ela, sozinho, quando uma leitura a mostra conectada. Qualquer escolha da pessoa desiste
   * da troca (ela não é arrancada de onde já está trabalhando).
   */
  readonly wish: string | undefined;
  /**
   * Ao abrir com uma remota lembrada, quantas amostras ainda se espera por ela antes de montar a
   * local (`0`, nenhuma: a árvore monta): a da local não nasce só para sair logo depois.
   */
  readonly held: number;
}

interface Overview {
  readonly status: Fleet['status'];
  readonly list: readonly Machine[];
}

/** Os medidores e como pôr neles uma leitura nova. */
interface Meter extends Gauges {
  readonly put: (machines: readonly MachineView[]) => void;
}

/** O que os medidores guardam de uma máquina: o uso e, quando vieram, os limites e as contas. */
function readingOf({ usage, jobs, accounts }: MachineView): Reading {
  return {
    usage,
    ...(jobs === undefined ? {} : { jobs }),
    ...(accounts === undefined ? {} : { accounts }),
  };
}

/**
 * Os medidores de uma interface: avisam quem assina só quando o uso, os limites ou as contas de
 * alguma máquina mudam.
 */
function meterOf(): Meter {
  const listeners = new Set<() => void>();
  let readings: ReadonlyMap<string, Reading> = new Map();
  let written = '[]';
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    read: () => readings,
    put: (machines) => {
      const entries = machines.map((machine) => [machine.id, readingOf(machine)] as const);
      const next = JSON.stringify(entries);
      if (next === written) return;
      written = next;
      readings = new Map(entries);
      listeners.forEach((listener) => listener());
    },
  };
}

/** As máquinas sem o que muda a cada leitura (o uso, os limites e as contas) e sem o foco. */
function plainOf(machines: readonly MachineView[]): readonly Machine[] {
  return machines.map(
    ({ usage: _usage, focused: _focused, jobs: _jobs, accounts: _accounts, ...machine }) => machine,
  );
}

/** A leitura nova das máquinas: a mesma de antes, se nada do que se mostra mudou. */
function overviewOf(last: Overview, machines: readonly MachineView[]): Overview {
  const list = plainOf(machines);
  const same = last.status === 'ready' && JSON.stringify(last.list) === JSON.stringify(list);
  return same ? last : { status: 'ready', list };
}

/**
 * O foco ao abrir: sempre na local (o processo principal nasce nela). Com uma remota lembrada neste
 * aparelho, ela fica esperada, e nada monta até a primeira leitura das máquinas.
 */
function remembered(): Focus {
  const machine = localStorage.getItem(KEY) ?? LOCAL_MACHINE;
  const wish = machine === LOCAL_MACHINE ? undefined : machine;
  return {
    machine: LOCAL_MACHINE,
    ready: true,
    entry: undefined,
    wish,
    held: wish === undefined ? 0 : PATIENCE,
  };
}

/** Indo para uma máquina, ainda por confirmar no processo principal. */
function toward(machine: string, entry?: Entry): Focus {
  return { machine, ready: false, entry, wish: undefined, held: 0 };
}

/** O mesmo foco, sem esperar mais pela remota lembrada: a árvore da local monta. */
function released(current: Focus): Focus {
  return current.held === 0 ? current : { ...current, held: 0 };
}

/**
 * A espera pela remota lembrada, diante de uma leitura: acaba quando ela já não está tentando (o
 * app fica na local, com ela esperada) ou quando a paciência acaba; cada amostra (`tick`) gasta uma.
 */
function waited(current: Focus, wished: MachineView | undefined, tick: boolean): Focus {
  const trying = wished === undefined || wished.state === 'connecting';
  if (current.held === 0 || !trying) return released(current);
  return tick ? { ...current, held: current.held - 1 } : current;
}

/** A máquina que o processo principal diz que está em foco, quando a interface mostra outra. */
function driftOf(current: Focus, machines: readonly MachineView[]): string | undefined {
  const main = machines.find((machine) => machine.focused)?.id;
  return current.ready && main !== undefined && main !== current.machine ? main : undefined;
}

/**
 * O foco diante de uma leitura das máquinas. A remota esperada que aparece conectada entra no lugar
 * da local. Se o processo principal aponta para outra máquina que a mostrada (ele tirou o foco de uma
 * que foi removida, por exemplo), a interface se acerta por ele: `trusted` diz que a leitura foi
 * pedida depois do último pedido de foco (uma de antes ainda falaria do foco antigo). A em foco que
 * saiu da lista dá lugar à local.
 */
function settledOf(
  current: Focus,
  machines: readonly MachineView[],
  { trusted, tick }: { readonly trusted: boolean; readonly tick: boolean },
): Focus {
  const wished = machines.find((machine) => machine.id === current.wish);
  if (wished?.state === 'connected' && current.machine === LOCAL_MACHINE) return toward(wished.id);
  const drift = trusted ? driftOf(current, machines) : undefined;
  if (drift !== undefined) return toward(drift);
  // A local nunca dá lugar a ninguém: mesmo fora da lista, é nela que o app fica.
  const listed = machines.some((machine) => machine.id === current.machine);
  if (current.machine !== LOCAL_MACHINE && !listed) return toward(LOCAL_MACHINE);
  return waited(current, wished, tick);
}

/** Desiste da remota esperada (a pessoa escolheu ficar onde está): nada mais a esperar. */
function settled(current: Focus): Focus {
  return current.wish === undefined ? current : { ...current, wish: undefined, held: 0 };
}

/**
 * Diz ao processo principal qual é a máquina em foco e, quando ele confirma, deixa a árvore dela
 * montar. Uma máquina que ele recusa dá lugar à local, que monta mesmo sem resposta (o modo web): o
 * app nunca fica sem árvore. `onAsk` marca a hora de cada pedido (as leituras de antes dele não
 * dizem o foco de agora). A em foco é guardada neste aparelho quando monta, menos a local que só
 * está no lugar de uma remota esperada. Com uma esperada, o primeiro toque ou tecla da pessoa
 * desiste da troca.
 */
function useFocus(onAsk: () => void): readonly [Focus, Dispatch<SetStateAction<Focus>>] {
  const [focus, setFocus] = useState(remembered);
  const { machine, ready, wish, held } = focus;
  useEffect(() => {
    let stale = false;
    onAsk();
    void window.verbo.remotes
      .focus({ machine })
      .then((answer) => answer.ok)
      .catch(() => false)
      .then((taken) => {
        if (stale) return;
        if (!taken && machine !== LOCAL_MACHINE) return setFocus(toward(LOCAL_MACHINE));
        setFocus((current) =>
          current.machine === machine && !current.ready ? { ...current, ready: true } : current,
        );
      });
    return () => {
      stale = true;
    };
  }, [machine, onAsk]);
  useEffect(() => {
    if (ready && held === 0 && wish === undefined) localStorage.setItem(KEY, machine);
  }, [machine, ready, wish, held]);
  const waiting = wish !== undefined;
  useEffect(() => {
    if (!waiting) return;
    const stay = (): void => setFocus(settled);
    window.addEventListener('pointerdown', stay, true);
    window.addEventListener('keydown', stay, true);
    return () => {
      window.removeEventListener('pointerdown', stay, true);
      window.removeEventListener('keydown', stay, true);
    };
  }, [waiting]);
  return [focus, setFocus];
}

/**
 * As máquinas desta interface (a local e as remotas) e a em foco. Lê o `overview` ao abrir, a cada
 * `remotes:changed`, a cada `host:restored` (o foco pode ter mudado no processo principal) e por
 * amostragem (o uso de cada uma é uma medida de fora do app), num pedido só para todas; o uso vai
 * para os medidores, e o resto só muda o estado quando muda de verdade. O foco é lembrado neste
 * aparelho: ao abrir, o app só vai sozinho para a remota lembrada quando ela está conectada (espera
 * um instante por ela; senão fica na local, sem esquecê-la, até a pessoa escolher algo). Ao trocar, primeiro a árvore da máquina
 * de antes sai da tela (`focused` fica `undefined`, e `arriving` diz para onde o foco vai), depois o
 * processo principal troca, e só então a da nova monta: o que uma mostra nunca vaza para a outra. Quando o processo principal aponta para
 * outra máquina que a mostrada, ou a em foco sai da lista, a interface se acerta.
 */
export function useFleet(every = EVERY): Fleet {
  const [overview, setOverview] = useState<Overview>({ status: 'loading', list: [] });
  /** A vez de cada leitura pedida, a da última que valeu e a do último pedido de foco. */
  const turn = useRef(0);
  const applied = useRef(0);
  const asked = useRef(0);
  const [focus, setFocus] = useFocus(
    useCallback(() => {
      asked.current = turn.current;
    }, []),
  );
  const [meter] = useState(meterOf);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const read = useCallback(
    (tick: boolean) => {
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
          if (machines === null) {
            setFocus(released);
            return setOverview((last) =>
              last.status === 'loading' ? { status: 'unavailable', list: [] } : last,
            );
          }
          meter.put(machines);
          setOverview((last) => overviewOf(last, machines));
          setFocus((current) =>
            settledOf(current, machines, { trusted: mine > asked.current, tick }),
          );
        });
    },
    [meter, setFocus],
  );
  const heard = useCallback(() => read(false), [read]);
  const sampled = useCallback(() => read(true), [read]);
  useEffect(() => {
    const offs = [
      window.verbo.on(remotesEvents.changed.channel, heard),
      window.verbo.on(hostEvents.restored.channel, heard),
    ];
    return () => offs.forEach((off) => off());
  }, [heard]);
  useSample(sampled, every);
  const choose = useCallback(
    (machine: string, entry?: Entry) =>
      setFocus((current) =>
        current.machine === machine ? settled(current) : toward(machine, entry),
      ),
    [setFocus],
  );
  return {
    status: overview.status,
    list: overview.list,
    several: overview.list.some((machine) => !machine.local),
    focused: focus.ready && focus.held === 0 ? focus.machine : undefined,
    arriving: focus.ready ? undefined : focus.machine,
    entry: focus.entry,
    gauges: meter,
    focus: choose,
    reload: heard,
  };
}
