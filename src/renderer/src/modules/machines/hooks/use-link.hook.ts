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

/**
 * O passo do fluxo: fechado; o endereço; testando pelo `ssh`; ou o resultado do teste (com `busy`
 * enquanto confia nas chaves ou guarda a máquina).
 */
type Flow =
  | { readonly step: 'closed' }
  | { readonly step: 'address' }
  | { readonly step: 'testing' }
  | { readonly step: 'tested'; readonly probe: RemoteProbe; readonly busy: boolean };

export interface Link {
  readonly flow: Flow;
  readonly draft: Draft;
  /** Os campos que os schemas recusam agora (os obrigatórios vazios também): com algum, não se testa. */
  readonly invalid: readonly Field[];
  /** O endereço como vai num comando de `ssh` (`-p porta usuario@maquina`), para os que a pessoa roda. */
  readonly address: string;
  /** Por que a última chamada (testar, confiar, adicionar) não deu. */
  readonly error: string | undefined;
  /** A máquina apresentou outra chave na hora de confiar: nada foi guardado. */
  readonly refused: boolean;
  readonly start: () => void;
  readonly close: () => void;
  readonly edit: (field: Field, value: string) => void;
  /** Volta ao endereço, com o que foi digitado. */
  readonly back: () => void;
  /** Testa o endereço pelo `ssh`, sem guardar nada. */
  readonly test: () => void;
  /** Passa a confiar nas chaves mostradas (pelas impressões digitais) e testa de novo. */
  readonly trust: () => void;
  /** Guarda a máquina e fecha o fluxo. */
  readonly add: () => void;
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

/**
 * O fluxo de ligar uma máquina remota, num caminho só: o endereço (validado na hora pelos schemas dos
 * contratos), o teste pelo `ssh` (que nada guarda) e, pelo que ele achou, o próximo passo: confiar
 * nas chaves que a pessoa conferiu (e testar de novo) ou guardar a máquina. Fechar no meio descarta
 * a resposta que ainda vier; `onAdded` avisa quem mostra a lista.
 */
export function useLink(onAdded: () => void): Link {
  const [flow, setFlow] = useState<Flow>({ step: 'closed' });
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | undefined>();
  const [refused, setRefused] = useState(false);
  /** A vez do fluxo: cada abrir, fechar ou testar começa outra, e a resposta de uma antiga não vale. */
  const turn = useRef(0);
  const begin = (next: Flow): number => {
    turn.current += 1;
    setError(undefined);
    setRefused(false);
    setFlow(next);
    return turn.current;
  };
  const test = async (): Promise<void> => {
    const mine = begin({ step: 'testing' });
    const probed = await window.verbo.remotes.probe(addressOf(draft));
    if (mine !== turn.current) return;
    if (probed.ok) return setFlow({ step: 'tested', probe: probed.value, busy: false });
    setError(probed.error.message);
    setFlow({ step: 'address' });
  };
  const trust = async (probe: RemoteProbe): Promise<void> => {
    const mine = turn.current;
    setFlow({ step: 'tested', probe, busy: true });
    const trusted = await window.verbo.remotes.trust({
      ...addressOf(draft),
      fingerprints: probe.keys.map((key) => key.fingerprint),
    });
    if (mine !== turn.current) return;
    if (trusted.ok && trusted.value.trusted) return test();
    setFlow({ step: 'tested', probe, busy: false });
    setRefused(trusted.ok);
    setError(trusted.ok ? undefined : trusted.error.message);
  };
  const add = async (probe: RemoteProbe): Promise<void> => {
    const mine = turn.current;
    setFlow({ step: 'tested', probe, busy: true });
    const added = await window.verbo.remotes.add({ name: draft.name.trim(), ...addressOf(draft) });
    if (mine !== turn.current) return;
    if (!added.ok) {
      setFlow({ step: 'tested', probe, busy: false });
      return setError(added.error.message);
    }
    begin({ step: 'closed' });
    onAdded();
  };
  return {
    flow,
    draft,
    invalid: FIELDS.filter((field) => !valid(field, draft[field])),
    address: spokenOf(draft),
    error,
    refused,
    start: () => {
      setDraft(EMPTY);
      begin({ step: 'address' });
    },
    close: () => void begin({ step: 'closed' }),
    edit: (field, value) => setDraft((last) => ({ ...last, [field]: value })),
    back: () => void begin({ step: 'address' }),
    test: () => void test(),
    trust: () => {
      if (flow.step === 'tested') void trust(flow.probe);
    },
    add: () => {
      if (flow.step === 'tested') void add(flow.probe);
    },
  };
}
