import { seatOf, type Seat } from '../../../../../shared/kernel/seat';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Connection, Provider } from '../../../../../shared/schemas/connection.schema';
import type { Connections } from '../../settings/hooks/use-connections.hook';
import { useMine, type Mine } from './use-mine.hook';
import type { Revision } from './use-revision.hook';

/** A conta de um agente do projeto para a pessoa: o provedor com que ele roda e o assento. */
export interface AgentSeat {
  readonly agent: Agent;
  readonly provider: Provider;
  readonly seat: Seat;
}

export interface Seats {
  /** O arquivo da pessoa no projeto: como cada agente roda para ela e com que conta. */
  readonly mine: Mine;
  /** As contas desta máquina (nenhuma enquanto não chegam). */
  readonly connections: readonly Connection[];
  /** Cada agente, na ordem da lista (vazia enquanto o arquivo da pessoa ou as contas não chegam). */
  readonly all: readonly AgentSeat[];
  /** Os slugs dos agentes pendentes: mais de uma conta do provedor e nenhuma escolhida. */
  readonly pending: readonly string[];
}

/** Cada agente com o provedor com que roda para a pessoa e a conta dele. */
function seatsOf(
  agents: readonly Agent[],
  mine: Extract<Mine['state'], { status: 'ready' }>,
  connections: readonly Connection[],
): AgentSeat[] {
  return agents.map((agent) => {
    const { provider } = mine.runtimes[agent.slug] ?? agent.runtime;
    return { agent, provider, seat: seatOf(provider, connections, mine.accounts[agent.slug]) };
  });
}

/**
 * A conta com que cada agente do projeto roda para a pessoa: o provedor é o que ela escolheu para o
 * agente (senão, o padrão dele), e a conta é a que ela escolheu ou a única do provedor; com mais de
 * uma e nenhuma escolhida, o agente fica pendente. Fora de um projeto nada fica pendente: a conta é
 * a desta máquina.
 */
export function useSeats(
  project: string | undefined,
  agents: readonly Agent[],
  connections: Connections['state'],
  revision?: Revision,
): Seats {
  const mine = useMine(project, revision);
  if (mine.state.status !== 'ready' || connections.status !== 'ready')
    return { mine, connections: [], all: [], pending: [] };
  const all = seatsOf(agents, mine.state, connections.connections);
  const pending = all
    .filter(({ seat }) => seat.status === 'pending')
    .map(({ agent }) => agent.slug);
  return {
    mine,
    connections: connections.connections,
    all,
    pending: project === undefined ? [] : pending,
  };
}
