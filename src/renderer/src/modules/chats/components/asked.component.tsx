import type { ReactElement } from 'react';
import { Bubble } from '../../../design-system/primitives/bubble.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useWording } from '../hooks/use-wording.hook';

type Asked = Extract<ChatEvent, { type: 'ask' }>;

/** O que o agente perguntou, no topo do quadro: o ícone de pedido e a frase. */
function Title({ children }: { readonly children: string }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Icon name="ask" size="small" tone="accent" />
      <Text inline size="small">
        {children}
      </Text>
    </Stack>
  );
}

/** Uma permissão já respondida: a ferramenta, o que ela ia fazer e se a pessoa permitiu. */
function Permitted({
  ask,
  answer,
}: {
  readonly ask: Extract<Asked['ask'], { kind: 'permission' }>;
  readonly answer: Asked['answer'];
}): ReactElement {
  const wording = useWording();
  const decision = answer.kind === 'permission' ? answer.decision : 'deny';
  return (
    <>
      <Title>{wording.askPermission(ask.tool)}</Title>
      {ask.input !== '' && (
        <Text size="small" tone="faint">
          {ask.input}
        </Text>
      )}
      <Text inline size="small" tone={decision === 'deny' ? 'danger' : 'muted'}>
        {wording.decisions[decision]}
      </Text>
    </>
  );
}

/** Uma aprovação já respondida: a branch, quantos itens a pessoa aprovou e quais. */
function Approved({
  ask,
  answer,
}: {
  readonly ask: Extract<Asked['ask'], { kind: 'approval' }>;
  readonly answer: Asked['answer'];
}): ReactElement {
  const wording = useWording();
  const approved = answer.kind === 'approval' ? answer.approved : [];
  return (
    <>
      <Title>{wording.askApproval(ask.branch)}</Title>
      <Text inline size="small" tone={approved.length === 0 ? 'danger' : 'muted'}>
        {wording.approvedOf(approved.length, ask.items.length)}
      </Text>
      {approved.map((item) => (
        <Text inline key={item} size="small" tone="faint">
          {item}
        </Text>
      ))}
    </>
  );
}

/** Perguntas já respondidas: cada pergunta e, embaixo, a resposta da pessoa (ou nenhuma). */
function Answered({
  ask,
  answer,
}: {
  readonly ask: Extract<Asked['ask'], { kind: 'questions' }>;
  readonly answer: Asked['answer'];
}): ReactElement {
  const wording = useWording();
  const answers = answer.kind === 'questions' ? answer.answers : {};
  return (
    <>
      <Title>{wording.askQuestions}</Title>
      {ask.questions.map((question) => (
        <Stack align="start" gap="none" key={question.question}>
          <Text inline size="small" tone="faint">
            {question.question}
          </Text>
          <Text inline size="small">
            {answers[question.question] || wording.unanswered}
          </Text>
        </Stack>
      ))}
    </>
  );
}

/**
 * Um pedido já respondido, gravado na conversa como mais uma fala do agente, no quadro dela: o que
 * ele pediu (uma permissão, perguntas, uma aprovação) e o que a pessoa respondeu.
 */
export function AskedComponent({ event }: { readonly event: Asked }): ReactElement {
  const { ask, answer } = event;
  return (
    <Bubble variant="message">
      {ask.kind === 'permission' && <Permitted answer={answer} ask={ask} />}
      {ask.kind === 'approval' && <Approved answer={answer} ask={ask} />}
      {ask.kind === 'questions' && <Answered answer={answer} ask={ask} />}
    </Bubble>
  );
}
