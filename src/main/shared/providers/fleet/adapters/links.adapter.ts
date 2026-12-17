import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { LinkState } from '../../../../../shared/schemas/host.schema';
import {
  LOCAL_MACHINE,
  type MachineSync,
  type Remote,
  type RemoteState,
} from '../../../../../shared/schemas/remote.schema';
import type { ServerInfo } from '../../../../../shared/schemas/wire.schema';
import {
  FleetProvider,
  type FleetChange,
  type FleetSync,
  type MachineState,
  type Release,
} from '../fleet.provider';

/** Como uma conexão está: o estado, quem respondeu e o erro da última falha. */
interface Status {
  readonly state: LinkState;
  readonly server: ServerInfo | null;
  readonly error: string | null;
}

/**
 * A conexão com o servidor de uma máquina, no que a frota usa dela. É o que o provider da conexão
 * (`link`) oferece: a montagem entrega as conexões prontas, e este adapter não cria nenhuma.
 */
export interface Connection {
  connect(): Promise<Result<ServerInfo, AppError>>;
  call(channel: string, input: unknown): Promise<Result<unknown, AppError>>;
  status(): Result<Status, AppError>;
  listen(listener: (channel: string, data: unknown) => void): Result<boolean, AppError>;
  watch(listener: () => void): Result<boolean, AppError>;
  close(): Result<boolean, AppError>;
}

/** Por que o fio de uma máquina remota não ficou de pé, na última tentativa (o que o túnel disse). */
interface LineFault {
  readonly state: RemoteState;
  readonly detail: string;
}

/** A linha de uma máquina remota: a conexão dela e o diagnóstico do túnel por onde ela passa. */
export interface Line {
  readonly link: Connection;
  /** `null` enquanto o túnel não tem falha a dizer. */
  readonly diagnosis: () => LineFault | null;
  /** Esquece o diagnóstico: a pessoa pediu uma tentativa nova, e o de antes não vale mais. */
  readonly forget: () => void;
}

/** As conexões da frota e como abrir a de uma máquina remota. */
export interface Fleet {
  /** A conexão com o servidor desta máquina, que a montagem conecta (e sobe, se preciso). */
  readonly local: Connection;
  /** O nome desta máquina enquanto o servidor dela não diz o dele. */
  readonly name: string;
  /** Abre a linha de uma máquina remota. Sem isto (o modo web, que não tem túnel), nenhuma é aberta. */
  readonly open?: (remote: Remote) => Line;
  /** A interface dona da frota: a versão que os servidores das remotas seguem. */
  readonly release: Release;
}

/** Uma máquina remota da frota: como ela foi guardada e a linha aberta para ela. */
interface Member {
  readonly remote: Remote;
  readonly line: Line;
}

/** Como a conexão está, com os nomes dos estados de uma máquina. */
const STATES: Readonly<Record<LinkState, RemoteState>> = {
  connected: 'connected',
  connecting: 'connecting',
  offline: 'offline',
  // O servidor recusou a apresentação e a conexão parou: ele fala outra versão do protocolo (a
  // conexão de uma remota trata as outras recusas como uma falha a tentar de novo).
  refused: 'incompatible',
};

/** Os estados em que vale mandar uma chamada: conectada, ou chegando (a chamada espera um pouco). */
const REACHABLE: ReadonlySet<RemoteState> = new Set(['connected', 'connecting']);

/**
 * Os erros de uma chamada que dizem que a remota está fora (caiu no meio, ou a conexão desistiu de
 * esperar): viram o aviso com o nome dela.
 */
const GONE: ReadonlySet<string> = new Set(['server-offline', 'server-unreachable']);

/** O endereço por extenso (`usuario@maquina:porta`; um IPv6 com porta vai entre colchetes). */
function addressOf(remote: Remote): string {
  const user = remote.user === null ? '' : `${remote.user}@`;
  if (remote.port === null) return `${user}${remote.host}`;
  const host = remote.host.includes(':') ? `[${remote.host}]` : remote.host;
  return `${user}${host}:${String(remote.port)}`;
}

/** O mesmo lugar para o `ssh`: outro endereço pede outra conexão. */
function sameAddress(a: Remote, b: Remote): boolean {
  return a.host === b.host && a.user === b.user && a.port === b.port;
}

/**
 * O estado de uma remota e o que dizer dele, juntando o da conexão com o que o túnel disse da
 * última tentativa (`fault`). Conectada, nada a dizer. Com um diagnóstico do túnel, vale o dele.
 * Tentando de novo depois de uma falha que o túnel não explicou (a conexão guarda o erro dela), a
 * máquina está fora do ar; sem falha nenhuma, está chegando.
 */
function conditionOf(link: Status, fault: LineFault | null): Pick<MachineState, 'state' | 'error'> {
  if (link.state === 'connected') return { state: 'connected', error: null };
  if (fault) return { state: fault.state, error: fault.detail };
  const retrying = link.state === 'connecting' && link.error !== null;
  return { state: retrying ? 'offline' : STATES[link.state], error: link.error };
}

/** A chamada a uma máquina remota que não está de pé: diz qual é, e o que se sabe do motivo. */
function away(name: string, detail: string | null): Result<never, AppError> {
  return fail({
    code: 'server-offline',
    message: `A máquina ${name} está fora do ar${detail === null ? '.' : `: ${detail}`}`,
  });
}

function unknown(machine: string): Result<never, AppError> {
  return fail({
    code: 'not-found',
    message: `A máquina ${machine} não está ligada a esta interface.`,
  });
}

/**
 * A frota sobre as conexões que a montagem entrega: a local, que existe sempre, e uma por máquina
 * remota da lista, aberta pela fábrica da montagem. O estado de cada remota junta o da conexão com o
 * que o túnel disse da última tentativa.
 */
export class LinksAdapter extends FleetProvider {
  private readonly members = new Map<string, Member>();
  /** Como o servidor de cada remota está com a versão da interface, pelo último que se marcou. */
  private readonly syncs = new Map<string, MachineSync>();
  private current: string = LOCAL_MACHINE;
  private readonly listeners: ((machine: string, channel: string, data: unknown) => void)[] = [];
  private readonly watchers: ((change: FleetChange) => void)[] = [];

  constructor(private readonly fleet: Fleet) {
    super();
    fleet.local.listen((channel, data) => this.tell(LOCAL_MACHINE, channel, data));
    fleet.local.watch(() => this.changed('state'));
  }

  override sync(remotes: readonly Remote[]): Result<FleetSync, AppError> {
    const open = this.fleet.open;
    if (!open) return ok({ opened: [], closed: [] });
    const wanted = new Map(
      remotes.filter((remote) => remote.id !== LOCAL_MACHINE).map((remote) => [remote.id, remote]),
    );
    const leaving = [...this.members.values()].filter((member) => {
      const next = wanted.get(member.remote.id);
      return next === undefined || !sameAddress(next, member.remote);
    });
    leaving.forEach((member) => {
      this.members.delete(member.remote.id);
      this.syncs.delete(member.remote.id);
      member.line.link.close();
    });
    const renamed = [...this.members.values()].filter(
      (member) => wanted.get(member.remote.id)?.name !== member.remote.name,
    );
    const arriving = [...wanted.values()].filter((remote) => !this.members.has(remote.id));
    [...wanted.values()].forEach((remote) => this.keep(remote, open));
    const lost = this.current !== LOCAL_MACHINE && !this.members.has(this.current);
    if (lost) this.current = LOCAL_MACHINE;
    if (lost) this.changed('focus');
    if (leaving.length + arriving.length + renamed.length > 0) this.changed('state');
    return ok({
      opened: arriving.map((remote) => remote.id),
      closed: leaving.map((member) => member.remote.id),
    });
  }

  override async call(
    machine: string | null,
    channel: string,
    input: unknown,
  ): Promise<Result<unknown, AppError>> {
    const id = machine ?? this.current;
    if (id === LOCAL_MACHINE) return this.fleet.local.call(channel, input);
    const member = this.members.get(id);
    if (!member) return unknown(id);
    // Uma remota fora do ar responde na hora: a conexão dela só volta daqui a segundos (ou só
    // quando a pessoa resolver o que falta), e a interface não fica esperando por isso.
    const { name, state, error } = this.stateOf(member);
    if (!REACHABLE.has(state)) return away(name, error);
    const answered = await member.line.link.call(channel, input);
    if (answered.ok || !GONE.has(answered.error.code)) return answered;
    return away(name, answered.error.message);
  }

  override focus(machine: string): Result<string, AppError> {
    if (!this.linkOf(machine)) return unknown(machine);
    if (machine === this.current) return ok(machine);
    this.current = machine;
    this.changed('focus');
    return ok(machine);
  }

  override focused(): Result<string, AppError> {
    return ok(this.current);
  }

  override states(): Result<readonly MachineState[], AppError> {
    const local = this.fleet.local.status();
    if (!local.ok) return local;
    const here: MachineState = {
      id: LOCAL_MACHINE,
      name: local.value.server?.name ?? this.fleet.name,
      local: true,
      address: null,
      state: STATES[local.value.state],
      error: local.value.error,
      server: local.value.server,
      focused: this.current === LOCAL_MACHINE,
      sync: this.inStep(),
    };
    return ok([here, ...[...this.members.values()].map((member) => this.stateOf(member))]);
  }

  override release(): Result<Release, AppError> {
    return ok(this.fleet.release);
  }

  override mark(machine: string, sync: MachineSync): Result<MachineSync, AppError> {
    if (!this.members.has(machine)) return unknown(machine);
    this.syncs.set(machine, sync);
    this.changed('state');
    return ok(sync);
  }

  override reconnect(machine: string): Result<string, AppError> {
    if (machine === LOCAL_MACHINE)
      return fail({
        code: 'unavailable',
        message: 'A conexão com esta máquina volta sozinha: só uma remota é reconectada.',
      });
    const member = this.members.get(machine);
    if (!member) return unknown(machine);
    // O que o túnel disse da tentativa de antes não vale para esta: a máquina aparece chegando.
    member.line.forget();
    void member.line.link.connect();
    this.changed('state');
    return ok(machine);
  }

  override close(): Result<number, AppError> {
    const closed = [...this.members.values()];
    this.members.clear();
    this.syncs.clear();
    closed.forEach((member) => member.line.link.close());
    const lost = this.current !== LOCAL_MACHINE;
    this.current = LOCAL_MACHINE;
    if (lost) this.changed('focus');
    if (closed.length > 0) this.changed('state');
    return ok(closed.length);
  }

  override listen(
    listener: (machine: string, channel: string, data: unknown) => void,
  ): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  override watch(listener: (change: FleetChange) => void): Result<boolean, AppError> {
    this.watchers.push(listener);
    return ok(true);
  }

  private linkOf(machine: string): Connection | undefined {
    return machine === LOCAL_MACHINE ? this.fleet.local : this.members.get(machine)?.line.link;
  }

  /** Guarda a máquina como veio na lista: a que já tem linha só troca de nome, a nova ganha a dela. */
  private keep(remote: Remote, open: (remote: Remote) => Line): void {
    const member = this.members.get(remote.id);
    if (member) return void this.members.set(remote.id, { remote, line: member.line });
    const line = open(remote);
    this.members.set(remote.id, { remote, line });
    // O que chega de uma linha que já saiu da frota (fechada, ou trocada por outra) fica de lado.
    const mine = (): boolean => this.members.get(remote.id)?.line === line;
    line.link.listen((channel, data) => {
      if (mine()) this.tell(remote.id, channel, data);
    });
    line.link.watch(() => {
      if (mine()) this.changed('state');
    });
    void line.link.connect();
  }

  private stateOf(member: Member): MachineState {
    const { remote, line } = member;
    const status = line.link.status();
    const link: Status = status.ok
      ? status.value
      : { state: 'offline', server: null, error: status.error.message };
    // A recusa é do servidor (o protocolo): o túnel chegou lá, e o que ele disse antes não conta.
    const fault = link.state === 'refused' ? null : line.diagnosis();
    return {
      id: remote.id,
      name: remote.name,
      local: false,
      address: addressOf(remote),
      ...conditionOf(link, fault),
      server: link.server,
      focused: this.current === remote.id,
      sync: this.syncs.get(remote.id) ?? this.inStep(),
    };
  }

  /** Na versão da interface: a local sempre, e uma remota antes de alguma sincronização. */
  private inStep(): MachineSync {
    return {
      state: 'current',
      version: this.fleet.release.version,
      received: null,
      total: null,
      reason: null,
    };
  }

  private tell(machine: string, channel: string, data: unknown): void {
    this.listeners.forEach((listener) => listener(machine, channel, data));
  }

  private changed(change: FleetChange): void {
    this.watchers.forEach((watcher) => watcher(change));
  }
}
