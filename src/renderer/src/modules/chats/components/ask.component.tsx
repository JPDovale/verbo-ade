import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Bubble } from '../../../design-system/primitives/bubble.primitive';
import { Option } from '../../../design-system/primitives/option.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import type { Answer, Ask, Pending } from '../../../../../shared/schemas/chat.schema';
import { useAnswers, type Answers } from '../hooks/use-answers.hook';
import { useWording } from '../hooks/use-wording.hook';

type PermissionAsk = Extract<Ask, { kind: 'permission' }>;
type QuestionsAsk = Extract<Ask, { kind: 'questions' }>;
type ApprovalAsk = Extract<Ask, { kind: 'approval' }>;

/** O título de um pedido: o ícone de pedido e a frase. */
function Title({ children }: { readonly children: string }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Icon name="ask" size="medium" tone="accent" />
      <Text inline>{children}</Text>
    </Stack>
  );
}

/** Um pedido de permissão: a ferramenta, o que ela vai fazer, o porquê, e permitir ou negar. */
function Permission({
  ask,
  onAnswer,
}: {
  readonly ask: PermissionAsk;
  readonly onAnswer: (answer: Answer) => void;
}): ReactElement {
  const wording = useWording();
  const decide = (decision: 'allow' | 'always' | 'deny') => () =>
    onAnswer({ kind: 'permission', decision });
  return (
    <>
      <Title>{wording.askPermission(ask.tool)}</Title>
      {ask.input !== '' && <Output text={ask.input} />}
      {ask.reason && (
        <Text size="small" tone="faint">
          {ask.reason}
        </Text>
      )}
      <Stack direction="row" gap="small" wrap>
        <Spacer />
        <Button onPress={decide('deny')} variant="quiet">
          {wording.deny}
        </Button>
        <Button onPress={decide('always')}>{wording.allowAlways}</Button>
        <Button icon="ok" onPress={decide('allow')} variant="primary">
          {wording.allow}
        </Button>
      </Stack>
    </>
  );
}

/** Uma pergunta: o rótulo, o texto, as opções e, por último, escrever uma resposta com as próprias palavras. */
function Question({
  question,
  state,
}: {
  readonly question: QuestionsAsk['questions'][number];
  readonly state: Answers;
}): ReactElement {
  const wording = useWording();
  const written = state.other[question.question];
  const choice = question.multiSelect ? 'many' : 'one';
  return (
    <Stack align="stretch" gap="small">
      <Stack align="stretch" gap="none">
        {question.header !== '' && (
          <Text size="small" tone="faint">
            {question.header}
          </Text>
        )}
        <Text>{question.question}</Text>
      </Stack>
      <Stack align="stretch" gap="tiny">
        {question.options.map((option) => (
          <Option
            choice={choice}
            description={option.description}
            key={option.label}
            label={option.label}
            onPress={() => state.choose(question, option.label)}
            selected={state.chosen[question.question]?.includes(option.label) ?? false}
          />
        ))}
        <Option
          choice="one"
          description={wording.otherAnswerHint}
          label={wording.otherAnswer}
          onPress={() => state.write(question, written ?? '')}
          selected={written !== undefined}
        />
      </Stack>
      {written !== undefined && (
        <TextArea
          label={wording.otherAnswer}
          onChange={(text) => state.write(question, text)}
          placeholder={wording.otherAnswerHint}
          value={written}
        />
      )}
    </Stack>
  );
}

/**
 * Perguntas do assistente: cada uma com o rótulo, o texto e as opções (uma, ou várias quando ela
 * deixa), e uma última opção para escrever a resposta, que abre o campo de texto; responder quando
 * todas têm resposta.
 */
function Questions({
  ask,
  onAnswer,
}: {
  readonly ask: QuestionsAsk;
  readonly onAnswer: (answer: Answer) => void;
}): ReactElement {
  const wording = useWording();
  const state = useAnswers(ask.questions);
  return (
    <>
      <Title>{wording.askQuestions}</Title>
      {ask.questions.map((question) => (
        <Question key={question.question} question={question} state={state} />
      ))}
      <Stack direction="row" gap="small">
        <Spacer />
        <Button
          disabled={!state.complete}
          icon="send"
          onPress={() => onAnswer({ kind: 'questions', answers: state.answers })}
          variant="primary"
        >
          {wording.reply}
        </Button>
      </Stack>
    </>
  );
}

/**
 * Um pedido de aprovação: os itens que um eval apontou na branch, todos marcados para começar, e o
 * porquê. Só o que a pessoa deixar marcado fica aprovado; negar não aprova nada.
 */
function Approval({
  ask,
  onAnswer,
}: {
  readonly ask: ApprovalAsk;
  readonly onAnswer: (answer: Answer) => void;
}): ReactElement {
  const wording = useWording();
  const [chosen, setChosen] = useState<readonly string[]>(ask.items);
  const toggle = (item: string) => () =>
    setChosen(chosen.includes(item) ? chosen.filter((other) => other !== item) : [...chosen, item]);
  return (
    <>
      <Title>{wording.askApproval(ask.branch)}</Title>
      {ask.reason && <Text size="small">{ask.reason}</Text>}
      <Stack align="stretch" gap="tiny">
        {ask.items.map((item) => (
          <Option
            choice="many"
            key={item}
            label={item}
            onPress={toggle(item)}
            selected={chosen.includes(item)}
          />
        ))}
      </Stack>
      <Text size="small" tone="faint">
        {wording.approveHint}
      </Text>
      <Stack direction="row" gap="small" wrap>
        <Spacer />
        <Button onPress={() => onAnswer({ kind: 'approval', approved: [] })} variant="quiet">
          {wording.deny}
        </Button>
        <Button
          disabled={chosen.length === 0}
          icon="ok"
          onPress={() => onAnswer({ kind: 'approval', approved: [...chosen] })}
          variant="primary"
        >
          {wording.approve}
        </Button>
      </Stack>
    </>
  );
}

/** O pedido, pelo tipo dele. */
function Request({
  pending,
  onAnswer,
}: {
  readonly pending: Pending;
  readonly onAnswer: (answer: Answer) => void;
}): ReactElement {
  const { ask } = pending;
  if (ask.kind === 'permission') return <Permission ask={ask} onAnswer={onAnswer} />;
  if (ask.kind === 'approval') return <Approval ask={ask} key={pending.id} onAnswer={onAnswer} />;
  return <Questions ask={ask} key={pending.id} onAnswer={onAnswer} />;
}

/**
 * O pedido que o turno fez e espera a pessoa, no fim da conversa, no quadro de uma fala do agente
 * (a caixa de mensagem some até a resposta): uma permissão (permitir
 * uma vez, sempre neste chat, ou negar), perguntas com opções ou a aprovação de itens de uma branch.
 */
export function AskComponent({
  pending,
  onAnswer,
}: {
  readonly pending: Pending;
  readonly onAnswer: (answer: Answer) => void;
}): ReactElement {
  return (
    <Bubble variant="boxed">
      <Request onAnswer={onAnswer} pending={pending} />
    </Bubble>
  );
}
