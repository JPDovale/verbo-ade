import type { ReactElement } from 'react';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Thread } from '../hooks/use-thread.hook';
import { useWording } from '../hooks/use-wording.hook';
import { AskComponent } from './ask.component';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';

/** O pedido de um agente (ou subagente) que trabalha para o chat aberto, dizendo de quem é. */
export function MemberAskComponent({
  thread,
  asking,
  crew,
}: {
  readonly thread: Thread;
  readonly asking: NonNullable<Thread['asking']>;
  readonly crew: Crew;
}): ReactElement {
  const wording = useWording();
  const { chat, pending } = asking;
  const agent = crew.agents.find((candidate) => candidate.slug === chat.subject?.slug);
  return (
    <>
      <Text size="small" tone="muted">
        {wording.askedBy(chat.subagent?.label ?? agent?.name ?? chat.title)}
      </Text>
      <AskComponent
        onAnswer={(answer) => void thread.answer(chat.id, pending.id, answer)}
        pending={pending}
      />
    </>
  );
}
