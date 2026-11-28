import type { ReactElement, ReactNode } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { NavSection } from '../../../design-system/primitives/nav-section.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../../projects/hooks/use-wording.hook';
import { MarkComponent } from '../../rooms/components/mark.component';
import type { PlanEditor } from '../../rooms/hooks/use-plan.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';

/** Um agente ou uma sala, pelo slug. */
interface Opened {
  readonly kind: 'agent' | 'room';
  readonly slug: string;
}

/** O que as janelas mostram: os agentes e as salas abertos ficam marcados na barra. */
type Shown = { readonly kind: string } | { readonly kind: string; readonly slug: string };

export interface SidebarProps {
  /** Recolhida, a barra desliza para fora. */
  readonly collapsed: boolean;
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
  readonly opened: readonly Shown[];
  /** Os agentes pendentes: no projeto, mais de uma conta do provedor e nenhuma escolhida. */
  readonly pending?: readonly string[];
  /** O rascunho do agente sendo criado (nenhum fora da criação). */
  readonly draft: DraftEditor['draft'] | undefined;
  /** A sala sendo criada (nenhuma fora da criação). */
  readonly plan: PlanEditor['plan'] | undefined;
  readonly onNewAgent: () => void;
  readonly onNewRoom: () => void;
  readonly onOpen: (opened: Opened) => void;
  /** Onde se trabalha (a pasta pessoal ou um projeto), antes de tudo. */
  readonly place?: ReactNode;
  /** O que vem antes dos agentes, no topo da barra (os chats). */
  readonly top?: ReactNode;
}

/**
 * Um agente na barra: o mascote, o nome e, embaixo e discreto, o codinome (ou, pendente, o aviso de
 * escolher a conta).
 */
function AgentEntry({
  agent,
  active,
  pending,
  onPress,
}: {
  readonly agent: Agent;
  readonly active: boolean;
  readonly pending: boolean;
  readonly onPress: () => void;
}): ReactElement {
  const wording = useWording();
  return (
    <NavItem
      height="roomy"
      active={active}
      detail={pending ? wording.pending : agent.codename}
      label={agent.name}
      leading={
        <Mascot color={agent.avatar?.color ?? 'yellow'} shape={agent.avatar?.shape ?? 'classic'} />
      }
      onPress={onPress}
    />
  );
}

/**
 * A barra lateral da seção: o que vier no topo (os chats), os agentes e, separadas por um fio, as salas, cada seção com o "+" de
 * criar; cada sala com a marca dos mascotes dos agentes dela. Enquanto cria, o rascunho aparece no
 * topo da sua seção, com o nome (e, na sala, os agentes) que vai ganhando.
 */
export function SidebarComponent(props: SidebarProps): ReactElement {
  const text = useText();
  const { agents, rooms, opened, draft, plan, onOpen } = props;
  const isOpen = (kind: Opened['kind'], slug: string): boolean =>
    opened.some((item) => item.kind === kind && 'slug' in item && item.slug === slug);
  const membersOf = (slugs: readonly string[]): Agent[] =>
    slugs.flatMap((slug) => agents.filter((agent) => agent.slug === slug));
  return (
    <Sidebar collapsed={props.collapsed} label={text.agents}>
      {props.place}
      {props.top}
      <NavSection
        action={
          <IconButton icon="add" label={text.newAgent} onPress={props.onNewAgent} shape="small" />
        }
        title={text.agents}
      >
        {draft && (
          <NavItem
            height="roomy"
            active
            detail={draft.codename}
            label={draft.name.trim() || text.newAgent}
            leading={<Mascot color={draft.color} shape={draft.shape} />}
            onPress={() => {}}
          />
        )}
        {agents.map((agent) => (
          <AgentEntry
            active={isOpen('agent', agent.slug)}
            agent={agent}
            key={agent.slug}
            pending={props.pending?.includes(agent.slug) ?? false}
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
        {plan && (
          <NavItem
            height="roomy"
            active
            detail={text.draft}
            label={plan.name.trim() || text.newRoom}
            leading={<MarkComponent agents={membersOf(plan.members)} />}
            onPress={() => {}}
          />
        )}
        {rooms.map((room) => (
          <NavItem
            height="roomy"
            active={isOpen('room', room.slug)}
            key={room.slug}
            leading={<MarkComponent agents={membersOf(room.members)} />}
            label={room.name}
            onPress={() => onOpen({ kind: 'room', slug: room.slug })}
          />
        ))}
      </NavSection>
    </Sidebar>
  );
}
