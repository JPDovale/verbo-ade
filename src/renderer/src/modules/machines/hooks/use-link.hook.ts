import { useRef, useState } from 'react';
import {
  remoteHostSchema,
  remoteNameSchema,
  remotePortSchema,
  remoteUserSchema,
  type RemoteAddress,
  type RemoteProbe,
} from '../../../../../shared/schemas/remote.schema';

/** O que a pessoa digita de uma máquina: como ela aparece e onde o `ssh` a acha. */
interface Draft {
  readonly name: string;
  readonly host: string;
  readonly user: string;
  readonly port: string;
}

export type Field = keyof Draft;

/** Os campos, na ordem do formulário. */
const FIELDS: readonly Field[] = ['name', 'host', 'user', 'port'];

const EMPTY: Draft = { name: '', host: '', user: '', port: '' };

/** Uma máquina já ligada cuja chave está sendo conferida. */
interface Target {
  readonly id: string;
  readonly name: string;
}

/**
 * O passo do fluxo: fechado; o endereço; testando pelo `ssh`; o resultado do teste (com `busy`
 * enquanto confia na chave, guarda a máquina ou a reconecta); ou, conferindo uma máquina já ligada,
 * sem nem dar para testar (`gone`: ela saiu da lista).
 */
type Flow =
  | { readonly step: 'closed' }
  | { readonly step: 'address' }
  | { readonly step: 'testing' }
  | { readonly step: 'tested'; readonly probe: RemoteProbe; readonly busy: boolean }
  | { readonly step: 'failed'; readonly gone: boolean };

export interface Link {
  readonly flow: Flow;
  readonly draft: Draft;
  /** Os campos que os schemas recusam agora (os obrigatórios vazios também): com algum, não se testa. */
  readonly invalid: readonly Field[];
  /** O endereço como vai num comando de `ssh` (`-p porta usuario@maquina`), para os que a pessoa roda. */
  readonly address: string;
  /** Por que a última chamada (testar, confiar, adicionar, reconectar) não deu. */
  readonly error: string | undefined;
  /** O código do erro, quando o que não deu foi confiar na chave (o texto dele vem dos catálogos). */
  readonly trustFailure: string | undefined;
  /** A máquina apresentou outra chave na hora de confiar: nada foi guardado. */
  readonly refused: boolean;
  /** A máquina já ligada cuja chave está sendo conferida; sem ela, o fluxo é o de adicionar uma. */
  readonly checking: Target | undefined;
  readonly start: () => void;
  readonly close: () => void;
  readonly edit: (field: Field, value: string) => void;
  /** Volta ao endereço, com o que foi digitado. */
  readonly back: () => void;
  /** Testa o endereço pelo `ssh`, sem guardar nada. */
  readonly test: () => void;
  /**
   * Passa a confiar na chave mostrada (só ela, pela impressão digital). Adicionando, testa de novo;
   * conferindo uma máquina já ligada, pede a reconexão dela e fecha.
   */
  readonly trust: () => void;
  /** Guarda a máquina e fecha o fluxo. */
  readonly add: () => void;
  /** Confere a chave de uma máquina já ligada: lê o endereço dela na lista e o testa. */
  readonly check: (machine: Target) => void;
  /** Conferindo uma máquina já ligada: tenta de novo a conexão dela, agora, e fecha o fluxo. */
  readonly reconnect: () => void;
}

/** Se o campo passa no schema dele: o usuário e a porta podem ficar vazios (valem os do `ssh`). */
function valid(field: Field, value: string): boolean {
  const typed = value.trim();
  if (field === 'name') return remoteNameSchema.safeParse(value).success;
  if (field === 'host') return remoteHostSchema.safeParse(typed).success;
  if (typed === '') return true;
  if (field === 'user') return remoteUserSchema.safeParse(typed).success;
  return /^\d+$/.test(typed) && remotePortSchema.safeParse(Number(typed)).success;
}

/** O endereço como os contratos o recebem: vazio vira `null` (o do `ssh`). */
function addressOf(draft: Draft): RemoteAddress {
  const user = draft.user.trim();
  const port = draft.port.trim();
  return {
    host: draft.host.trim(),
    user: user === '' ? null : user,
    port: port === '' ? null : Number(port),
  };
}

/**
 * O endereço como a pessoa o digita no terminal, depois de `ssh` ou `ssh-copy-id`: a porta (quando há
 * uma) e `usuario@maquina` (sem usuário, só a máquina).
 */
function spokenOf(draft: Draft): string {
  const { host, user, port } = addressOf(draft);
  const target = user === null ? host : `${user}@${host}`;
  return port === null ? target : `-p ${String(port)} ${target}`;
}

/** O que o fluxo guarda entre um passo e outro. */
interface State {
  readonly flow: Flow;
  readonly draft: Draft;
  readonly error: string | undefined;
  readonly trustFailure: string | undefined;
  readonly refused: boolean;
  readonly checking: Target | undefined;
}

const CLOSED: State = {
  flow: { step: 'closed' },
  draft: EMPTY,
  error: undefined,
  trustFailure: undefined,
  refused: false,
  checking: undefined,
};

/** O que cada passo do fluxo usa para andar. */
interface Steps {
  readonly state: State;
  readonly patch: (next: Partial<State>) => void;
  /** Começa outra vez do fluxo, sem os erros da de antes (as respostas dela não valem mais), e diz qual é. */
  readonly begin: (next: Partial<State>) => number;
  /** A vez de agora, e se uma resposta ainda é dela. */
  readonly turn: () => number;
  readonly live: (mine: number) => boolean;
  readonly onDone: () => void;
}

/**
 * Testa o endereço pelo `ssh` e mostra o que achou. Sem nem conseguir testar, volta ao endereço
 * com o motivo (conferindo uma máquina já ligada, não há endereço a mudar: fica o motivo).
 */
async function probe(steps: Steps, draft: Draft, target: Target | undefined): Promise<void> {
  const mine = steps.begin({ flow: { step: 'testing' } });
  const probed = await window.verbo.remotes.probe(addressOf(draft));
  if (!steps.live(mine)) return;
  if (probed.ok) return steps.patch({ flow: { step: 'tested', probe: probed.value, busy: false } });
  steps.patch({
    error: probed.error.message,
    flow: target === undefined ? { step: 'address' } : { step: 'failed', gone: false },
  });
}

/** Pede a reconexão da máquina já ligada, fecha o fluxo e avisa quem mostra a lista. */
async function reconnect(steps: Steps, target: Target, found: RemoteProbe): Promise<void> {
  const mine = steps.turn();
  steps.patch({ flow: { step: 'tested', probe: found, busy: true } });
  const done = await window.verbo.remotes.reconnect({ machine: target.id });
  if (!steps.live(mine)) return;
  if (!done.ok)
    return steps.patch({
      flow: { step: 'tested', probe: found, busy: false },
      error: done.error.message,
    });
  steps.begin(CLOSED);
  steps.onDone();
}

/**
 * Passa a confiar na chave mostrada: só a primeira (o teste devolve uma, a mais forte que a máquina
 * apresenta), e só ela vai ao processo principal. Deu: adicionando, testa de novo; conferindo uma
 * máquina já ligada, a reconecta. Não deu: fica no resultado, com o código do erro.
 */
async function trust(steps: Steps, found: RemoteProbe): Promise<void> {
  const [key] = found.keys;
  if (key === undefined) return;
  const { draft, checking } = steps.state;
  const mine = steps.turn();
  steps.patch({
    flow: { step: 'tested', probe: found, busy: true },
    error: undefined,
    trustFailure: undefined,
    refused: false,
  });
  const trusted = await window.verbo.remotes.trust({
    ...addressOf(draft),
    fingerprints: [key.fingerprint],
  });
  if (!steps.live(mine)) return;
  if (trusted.ok && trusted.value.trusted)
    return checking === undefined
      ? probe(steps, draft, checking)
      : reconnect(steps, checking, found);
  steps.patch({
    flow: { step: 'tested', probe: found, busy: false },
    refused: trusted.ok,
    trustFailure: trusted.ok ? undefined : trusted.error.code,
    error: trusted.ok ? undefined : trusted.error.message,
  });
}

/** Guarda a máquina, fecha o fluxo e avisa quem mostra a lista. */
async function add(steps: Steps, found: RemoteProbe): Promise<void> {
  const { draft } = steps.state;
  const mine = steps.turn();
  steps.patch({ flow: { step: 'tested', probe: found, busy: true } });
  const added = await window.verbo.remotes.add({ name: draft.name.trim(), ...addressOf(draft) });
  if (!steps.live(mine)) return;
  if (!added.ok)
    return steps.patch({
      flow: { step: 'tested', probe: found, busy: false },
      error: added.error.message,
    });
  steps.begin(CLOSED);
  steps.onDone();
}

/**
 * Confere a chave de uma máquina já ligada: lê o endereço dela na lista guardada (o `overview` só o
 * tem por extenso) e o testa. Sem a lista, ou sem ela na lista, fica o motivo.
 */
async function check(steps: Steps, target: Target): Promise<void> {
  const mine = steps.begin({ flow: { step: 'testing' }, checking: target, draft: EMPTY });
  const listed = await window.verbo.remotes.list({});
  if (!steps.live(mine)) return;
  const remote = listed.ok ? listed.value.remotes.find((one) => one.id === target.id) : undefined;
  if (remote === undefined)
    return steps.patch({
      flow: { step: 'failed', gone: listed.ok },
      error: listed.ok ? undefined : listed.error.message,
    });
  const draft: Draft = {
    name: remote.name,
    host: remote.host,
    user: remote.user ?? '',
    port: remote.port === null ? '' : String(remote.port),
  };
  steps.patch({ draft });
  return probe(steps, draft, target);
}

/**
 * O fluxo de ligar uma máquina remota, num caminho só: o endereço (validado na hora pelos schemas dos
 * contratos), o teste pelo `ssh` (que nada guarda) e, pelo que ele achou, o próximo passo: confiar
 * na chave que a pessoa conferiu (e testar de novo) ou guardar a máquina. O mesmo fluxo confere a
 * chave de uma máquina já ligada (`check`): começa no teste do endereço dela e, confiada a chave,
 * pede a reconexão no lugar de guardar. Fechar no meio descarta a resposta que ainda vier; `onDone`
 * avisa quem mostra a lista.
 */
export function useLink(onDone: () => void): Link {
  const [state, setState] = useState<State>(CLOSED);
  /** A vez do fluxo: cada abrir, fechar ou testar começa outra, e a resposta de uma antiga não vale. */
  const turn = useRef(0);
  const patch = (next: Partial<State>): void => setState((last) => ({ ...last, ...next }));
  const steps: Steps = {
    state,
    patch,
    begin: (next) => {
      turn.current += 1;
      patch({ error: undefined, trustFailure: undefined, refused: false, ...next });
      return turn.current;
    },
    turn: () => turn.current,
    live: (mine) => mine === turn.current,
    onDone,
  };
  const { flow, draft, checking } = state;
  const found = flow.step === 'tested' ? flow.probe : undefined;
  return {
    flow,
    draft,
    invalid: FIELDS.filter((field) => !valid(field, draft[field])),
    address: spokenOf(draft),
    error: state.error,
    trustFailure: state.trustFailure,
    refused: state.refused,
    checking,
    start: () => void steps.begin({ ...CLOSED, flow: { step: 'address' } }),
    close: () => void steps.begin({ flow: { step: 'closed' }, checking: undefined }),
    edit: (field, value) =>
      setState((last) => ({ ...last, draft: { ...last.draft, [field]: value } })),
    back: () => void steps.begin({ flow: { step: 'address' } }),
    test: () => void probe(steps, draft, checking),
    trust: () => {
      if (found !== undefined) void trust(steps, found);
    },
    // Conferindo uma máquina já ligada, não há o que guardar: o fim dela é reconectar.
    add: () => {
      if (found !== undefined && checking === undefined) void add(steps, found);
    },
    check: (machine) => void check(steps, machine),
    reconnect: () => {
      if (found !== undefined && checking !== undefined) void reconnect(steps, checking, found);
    },
  };
}
