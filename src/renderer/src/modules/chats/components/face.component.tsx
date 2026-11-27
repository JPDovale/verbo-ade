import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { MarkComponent } from '../../rooms/components/mark.component';

export interface FaceProps {
  readonly chat: Chat;
  readonly crew: Crew;
  /** Grande na barra lateral, pequeno no cabeçalho da janela. */
  readonly size: 'large' | 'small';
}

/** Os agentes de uma sala, na ordem dela. */
function membersOf(crew: Crew, room: Room): Agent[] {
  return room.members.flatMap((slug) => crew.agents.filter((agent) => agent.slug === slug));
}

/**
 * Com quem o chat conversa: o mascote do agente, a marca da sala (os mascotes dela) ou, num chat
 * livre (ou com um agente que não existe mais), a marca do provedor.
 */
export function FaceComponent({ chat, crew, size }: FaceProps): ReactElement {
  const { subject } = chat;
  const brand = <Brand name={chat.runtime.provider} size={size} />;
  if (subject?.kind === 'room') {
    const room = crew.rooms.find((candidate) => candidate.slug === subject.slug);
    return room ? <MarkComponent agents={membersOf(crew, room)} /> : brand;
  }
  const agent = crew.agents.find((candidate) => candidate.slug === subject?.slug);
  if (!agent) return brand;
  return (
    <Mascot
      color={agent.avatar?.color ?? 'yellow'}
      shape={agent.avatar?.shape ?? 'classic'}
      size={size === 'large' ? 'medium' : 'mini'}
    />
  );
}
