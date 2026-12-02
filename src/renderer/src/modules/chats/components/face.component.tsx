import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Mascot, type MascotProps } from '../../../design-system/primitives/mascot.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { MarkComponent } from '../../rooms/components/mark.component';

export interface FaceProps {
  readonly chat: Chat;
  readonly crew: Crew;
  /** Grande na barra lateral, médio numa fala, pequeno no cabeçalho da janela. */
  readonly size: 'large' | 'medium' | 'small';
  /** O que o chat está fazendo, para o mascote do agente mostrar. */
  readonly state?: MascotProps['state'];
  /** Os chats delegados a partir deste: com eles, o rosto é o da sala que eles formam. */
  readonly members?: readonly Chat[] | undefined;
}

/** O tamanho da marca e o do mascote em cada lugar, para ocuparem o mesmo quadrado. */
const SIZES = {
  large: { brand: 'large', mascot: 'medium' },
  medium: { brand: 'medium', mascot: 'small' },
  small: { brand: 'mini', mascot: 'mini' },
} as const;

/** Os agentes de uma sala, na ordem dela. */
function membersOf(crew: Crew, room: Room): Agent[] {
  return room.members.flatMap((slug) => crew.agents.filter((agent) => agent.slug === slug));
}

/** Os agentes que entraram nas conversas, cada um uma vez, na ordem em que entraram. */
function joinedOf(crew: Crew, chats: readonly Chat[]): Agent[] {
  const slugs = chats.flatMap(({ subject }) => (subject?.kind === 'agent' ? [subject.slug] : []));
  return [...new Set(slugs)].flatMap((slug) => crew.agents.filter((agent) => agent.slug === slug));
}

/**
 * Com quem o chat conversa: o mascote do agente, a marca da sala (os mascotes dela) ou, num chat
 * livre (ou com um agente que não existe mais), a marca do provedor. Com chats delegados a partir
 * dele, a marca da sala: os agentes que entraram, a começar por quem conduz.
 */
export function FaceComponent({ members, ...props }: FaceProps): ReactElement {
  // Os subagentes trabalham para o chat, mas não mudam o rosto dele.
  const agents = (members ?? []).filter((member) => member.subagent === undefined);
  if (agents.length > 0) return <Gathered members={agents} {...props} />;
  return <Alone {...props} />;
}

/** A marca da sala que um agente forma com os chats delegados a partir dele. */
function Gathered({
  chat,
  crew,
  state,
  members,
}: Pick<FaceProps, 'chat' | 'crew' | 'state'> & {
  readonly members: readonly Chat[];
}): ReactElement {
  return <MarkComponent agents={joinedOf(crew, [chat, ...members])} state={state} />;
}

/** O rosto de um chat que conversa sozinho. */
function Alone({ chat, crew, size, state }: Omit<FaceProps, 'members'>): ReactElement {
  const { subject } = chat;
  const brand = <Brand name={chat.runtime.provider} size={SIZES[size].brand} />;
  if (subject?.kind === 'room') {
    const room = crew.rooms.find((candidate) => candidate.slug === subject.slug);
    return room ? <MarkComponent agents={membersOf(crew, room)} /> : brand;
  }
  const agent = crew.agents.find((candidate) => candidate.slug === subject?.slug);
  if (!agent) return brand;
  return (
    <Mascot
      color={agent.avatar?.color ?? 'yellow'}
      seed={agent.slug}
      shape={agent.avatar?.shape ?? 'classic'}
      size={SIZES[size].mascot}
      state={state}
    />
  );
}
