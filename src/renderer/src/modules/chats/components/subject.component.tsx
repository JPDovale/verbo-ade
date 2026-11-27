import type { ReactElement, ReactNode } from 'react';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Subject } from '../../../../../shared/schemas/chat.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useText } from '../../language/hooks/use-text.hook';
import { MarkComponent } from '../../rooms/components/mark.component';
import { useWording } from '../hooks/use-wording.hook';

export interface SubjectProps {
  readonly crew: Crew;
  /** Com quem o chat novo vai conversar (nenhum: um chat livre). */
  readonly subject: Subject | undefined;
  readonly onChoose: (subject?: Subject) => void;
}

/** O id de uma escolha no seletor: `free`, `agent:<slug>` ou `room:<slug>`. */
function idOf(subject: Subject | undefined): string {
  return subject === undefined ? 'free' : `${subject.kind}:${subject.slug}`;
}

/** Uma opção (e a escolhida, no botão): o rosto e o nome, como o modelo no seletor dele. */
function Choice({ face, name }: { readonly face: ReactNode; readonly name: string }): ReactElement {
  return (
    <Stack direction="row" gap="tiny">
      {face}
      <Text inline size="small" tone="muted">
        {name}
      </Text>
    </Stack>
  );
}

/**
 * Com quem o chat novo conversa, no começo da caixa: livre (com o modelo que se escolhe ao lado), com
 * um agente (o modelo, o prompt e a conta são os dele) ou com uma sala (o líder conduz e delega).
 */
export function SubjectComponent({ crew, subject, onChoose }: SubjectProps): ReactElement {
  const wording = useWording();
  const text = useText();
  const free = {
    id: 'free',
    content: <Choice face={<Icon name="chats" size="small" />} name={wording.freeChat} />,
  };
  const agents = crew.agents.map((agent) => ({
    id: idOf({ kind: 'agent', slug: agent.slug }),
    content: (
      <Choice
        face={
          <Mascot
            color={agent.avatar?.color ?? 'yellow'}
            shape={agent.avatar?.shape ?? 'classic'}
            size="mini"
          />
        }
        name={agent.name}
      />
    ),
  }));
  const rooms = crew.rooms.map((room) => ({
    id: idOf({ kind: 'room', slug: room.slug }),
    content: (
      <Choice
        face={
          <MarkComponent
            agents={room.members.flatMap((slug) => crew.agents.filter((a) => a.slug === slug))}
          />
        }
        name={room.name}
      />
    ),
  }));
  const items = [free, ...agents, ...rooms];
  const groups = [
    { id: 'free', label: wording.freeChat, content: <Icon name="chats" />, items: [free] },
    { id: 'agents', label: text.agents, content: <Icon name="agents" />, items: agents },
    { id: 'rooms', label: text.rooms, content: <Icon name="rooms" />, items: rooms },
  ].filter((group) => group.items.length > 0);
  const selected = idOf(subject);
  const choose = (id: string): void => {
    const [kind, slug] = id.split(':');
    if ((kind === 'agent' || kind === 'room') && slug) return onChoose({ kind, slug });
    return onChoose();
  };
  return (
    <Dropdown
      heading={{ title: wording.withWhom, hint: wording.withWhomHint }}
      groups={groups}
      label={wording.withWhom}
      onChoose={choose}
      selected={selected}
      value={(items.find((item) => item.id === selected) ?? free).content}
      variant="chip"
    />
  );
}
