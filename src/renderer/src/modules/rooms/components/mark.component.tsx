import type { ReactElement } from 'react';
import { Cluster } from '../../../design-system/primitives/cluster.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';

/** Quantos mascotes cabem na marca; com mais agentes, três aparecem e o canto mostra o resto. */
const ROOM = 4;

/**
 * A marca de uma sala: os mascotes dos agentes dela num quadradinho, sobrepostos sem se espalharem
 * (um, dois, três em triângulo, quatro nos cantos; com mais, três e "+N"). Sem agentes, uma porta.
 */
export function MarkComponent({ agents }: { readonly agents: readonly Agent[] }): ReactElement {
  if (agents.length === 0) return <Icon name="rooms" size="small" tone="faint" />;
  const more = agents.length > ROOM ? agents.length - 3 : 0;
  return (
    <Cluster
      items={agents.slice(0, ROOM).map((agent) => (
        <Mascot
          color={agent.avatar?.color ?? 'yellow'}
          key={agent.slug}
          shape={agent.avatar?.shape ?? 'classic'}
          size="mini"
        />
      ))}
      more={more}
    />
  );
}
