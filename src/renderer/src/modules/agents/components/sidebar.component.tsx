import type { ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';

/** O que está aberto na janela principal: um agente ou uma sala, pelo slug. */
export interface Opened {
  readonly kind: 'agent' | 'room';
  readonly slug: string;
}

export interface SidebarProps {
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
  readonly opened: Opened | undefined;
  /** O rascunho do agente sendo criado (nenhum fora da criação). */
  readonly draft: DraftEditor['draft'] | undefined;
  /** O nome da sala sendo criada (nenhum fora da criação). */
  readonly plan: string | undefined;
  readonly onNewAgent: () => void;
  readonly onNewRoom: () => void;
  readonly onOpen: (opened: Opened) => void;
}

/** Um agente na barra: o mascote, o nome e, se o nome não for ele, o codinome. */
function AgentEntry({
  agent,
  active,
  onPress,
}: {
  readonly agent: Agent;
  readonly active: boolean;
  readonly onPress: () => void;
}): ReactElement {
  return (
    <NavItem
      active={active}
      detail={agent.codename === agent.name ? undefined : agent.codename}
      label={agent.name}
      leading={
        <Mascot
          color={agent.avatar?.color ?? 'yellow'}
          shape={agent.avatar?.shape ?? 'classic'}
          size="small"
        />
      }
      onPress={onPress}
    />
  );
}

/**
 * A barra lateral da seção: os agentes e, separadas por um fio, as salas, cada seção com o "+" de
 * criar. Enquanto cria, o rascunho aparece no topo da sua seção, com o nome que vai ganhando.
 */
export function SidebarComponent(props: SidebarProps): ReactElement {
  const text = useText();
  const { agents, rooms, opened, draft, plan, onOpen } = props;
  const isOpen = (kind: Opened['kind'], slug: string): boolean =>
    opened?.kind === kind && opened.slug === slug;
  return (
    <Sidebar label={text.agents}>
      <NavSection
        action={
          <IconButton icon="add" label={text.newAgent} onPress={props.onNewAgent} shape="small" />
        }
        title={text.agents}
      >
        {draft && (
          <NavItem
            active
            detail={text.draft}
            label={draft.name.trim() || draft.codename || text.newAgent}
            leading={<Mascot color={draft.color} shape={draft.shape} size="small" />}
            onPress={() => {}}
          />
        )}
        {agents.map((agent) => (
          <AgentEntry
            active={isOpen('agent', agent.slug)}
            agent={agent}
            key={agent.slug}
            onPress={() => onOpen({ kind: 'agent', slug: agent.slug })}
          />
        ))}
      </NavSection>
      <NavSection
        action={
          <IconButton icon="add" label={text.newRoom} onPress={props.onNewRoom} shape="small" />
        }
        title={text.rooms}
      >
        {plan !== undefined && (
          <NavItem
            active
            detail={text.draft}
            icon="rooms"
            label={plan.trim() || text.newRoom}
            onPress={() => {}}
          />
        )}
        {rooms.map((room) => (
          <NavItem
            active={isOpen('room', room.slug)}
            icon="rooms"
            key={room.slug}
            label={room.name}
            onPress={() => onOpen({ kind: 'room', slug: room.slug })}
          />
        ))}
      </NavSection>
    </Sidebar>
  );
}
