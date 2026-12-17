import { remotesEvents } from '../../../../shared/contracts/remotes.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import {
  LOCAL_MACHINE,
  type Remote,
  type RemoteAddress,
} from '../../../../shared/schemas/remote.schema';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { LinkedRepository } from '../repositories/linked.repository';

/** O id de uma máquina cujo nome não tem letra nem dígito (só símbolos, ou outro alfabeto). */
const FALLBACK = 'maquina';

/** A máquina que a pessoa quer ligar: o nome que ela deu e onde o `ssh` a acha. */
type Draft = RemoteAddress & { readonly name: string };

/**
 * O id que sai do nome (kebab-case, sem acento): nunca o da máquina local nem o de outra já ligada.
 * Tomado, ganha `-2`, `-3`… até achar um livre.
 */
function freeId(name: string, linked: readonly Remote[]): string {
  const base = slugify(name) || FALLBACK;
  const taken = new Set([LOCAL_MACHINE, ...linked.map((remote) => remote.id)]);
  if (!taken.has(base)) return base;
  for (let next = 2; ; next += 1) {
    const id = `${base}-${String(next)}`;
    if (!taken.has(id)) return id;
  }
}

/**
 * Liga uma máquina remota: ela entra no fim da lista com um id novo, e os clientes são avisados
 * (`remotes:changed`), para o processo principal abrir a conexão. Um endereço (máquina, usuário e
 * porta) que já está na lista é recusado: seriam duas conexões com o mesmo servidor.
 */
export class AddService {
  constructor(
    private readonly linked: LinkedRepository,
    private readonly transport: TransportProvider,
  ) {}

  execute(draft: Draft): Result<Remote, AppError> {
    const linked = this.linked.all();
    if (!linked.ok) return linked;
    const { name, host, user, port } = draft;
    const twin = linked.value.find(
      (remote) => remote.host === host && remote.user === user && remote.port === port,
    );
    if (twin)
      return fail({
        code: 'already-linked',
        message: `Esse endereço já está ligado, como ${twin.name}.`,
      });
    const remote: Remote = { id: freeId(name, linked.value), name, host, user, port };
    const written = this.linked.write([...linked.value, remote]);
    if (!written.ok) return written;
    this.transport.publish(remotesEvents.changed, {});
    return ok(remote);
  }
}
