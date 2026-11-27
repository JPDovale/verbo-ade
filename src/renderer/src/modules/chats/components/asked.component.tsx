import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useWording } from '../hooks/use-wording.hook';

type Asked = Extract<ChatEvent, { type: 'ask' }>;

/**
 * Um pedido já respondido, no histórico, discreto: a permissão (a ferramenta, o que ela ia fazer e se
 * a pessoa permitiu) ou cada pergunta com a resposta.
 */
export function AskedComponent({ event }: { readonly event: Asked }): ReactElement {
  const wording = useWording();
  const { ask, answer } = event;
  if (ask.kind === 'permission') {
    const decision = answer.kind === 'permission' ? answer.decision : 'deny';
    return (
      <Stack direction="row" gap="small">
        <Icon name="ask" size="small" tone={decision === 'deny' ? 'danger' : 'faint'} />
        <Text inline size="small" tone="faint">
          {ask.input === '' ? ask.tool : `${ask.tool} · ${ask.input}`}
        </Text>
        <Text inline size="small" tone={decision === 'deny' ? 'danger' : 'muted'}>
          {wording.decisions[decision]}
        </Text>
      </Stack>
    );
  }
  const answers = answer.kind === 'questions' ? answer.answers : {};
  return (
    <Stack align="start" gap="tiny">
      {ask.questions.map((question) => (
        <Stack direction="row" gap="small" key={question.question}>
          <Icon name="ask" size="small" tone="faint" />
          <Text inline size="small" tone="faint">
            {question.question}
          </Text>
          <Text inline size="small" tone="muted">
            {answers[question.question] || wording.unanswered}
          </Text>
        </Stack>
      ))}
    </Stack>
  );
}
