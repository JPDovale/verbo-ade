import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { LinkState } from '../../../../../shared/schemas/host.schema';
import {
  LOCAL_MACHINE,
  type Remote,
  type RemoteState,
} from '../../../../../shared/schemas/remote.schema';
import type { ServerInfo } from '../../../../../shared/schemas/wire.schema';
import {
  FleetProvider,
  type FleetChange,
  type FleetSync,
  type MachineState,
} from '../fleet.provider';

/**
 * A conexão com o servidor de uma máquina, no que a frota usa dela. É o que o provider da conexão
 * (`link`) oferece: a montagem entrega as conexões prontas, e este adapter não cria nenhuma.
 */
export interface Connection {
  connect(): Promise<Result<ServerInfo, AppError>>;
  call(channel: string, input: unknown): Promise<Result<unknown, AppError>>;
  status(): Result<
    {
      readonly state: LinkState;
      readonly server: ServerInfo | null;
      readonly error: string | null;
    },
    AppError
  >;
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
}

/** As conexões da frota e como abrir a de uma máquina remota. */
export interface Fleet {
  /** A conexão com o servidor desta máquina, que a montagem conecta (e sobe, se preciso). */
  readonly local: Connection;
  /** O nome desta máquina enquanto o servidor dela não diz o dele. */
  readonly name: string;
  /** Abre a linha de uma máquina remota. Sem isto (o modo web, que não tem túnel), nenhuma é aberta. */
  readonly open?: (remote: Remote) => Line;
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
  // O servidor recusou a apresentação: fala outra versão do protocolo.
  refused: 'incompatible',
};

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

  override call(
    machine: string | null,
    channel: string,
    input: unknown,
  ): Promise<Result<unknown, AppError>> {
    const id = machine ?? this.current;
    const link = this.linkOf(id);
    return link ? link.call(channel, input) : Promise.resolve(unknown(id));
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
    };
    return ok([here, ...[...this.members.values()].map((member) => this.stateOf(member))]);
  }

  override reconnect(machine: string): Result<string, AppError> {
    if (machine === LOCAL_MACHINE)
      return fail({
        code: 'unavailable',
        message: 'A conexão com esta máquina volta sozinha: só uma remota é reconectada.',
      });
    const member = this.members.get(machine);
    if (!member) return unknown(machine);
    void member.line.link.connect();
    return ok(machine);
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
    const link = status.ok
      ? status.value
      : { state: 'offline' as const, server: null, error: status.error.message };
    const fault = link.state === 'connected' || link.state === 'refused' ? null : line.diagnosis();
    return {
      id: remote.id,
      name: remote.name,
      local: false,
      address: addressOf(remote),
      state: fault?.state ?? STATES[link.state],
      error: link.state === 'connected' ? null : (fault?.detail ?? link.error),
      server: link.server,
      focused: this.current === remote.id,
    };
  }

  private tell(machine: string, channel: string, data: unknown): void {
    this.listeners.forEach((listener) => listener(machine, channel, data));
  }

  private changed(change: FleetChange): void {
    this.watchers.forEach((watcher) => watcher(change));
  }
}
