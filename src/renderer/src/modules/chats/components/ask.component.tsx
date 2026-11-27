import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { InputBox } from '../../../design-system/primitives/input-box.primitive';
import { Option } from '../../../design-system/primitives/option.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { Answer, Ask, Pending } from '../../../../../shared/schemas/chat.schema';
import { useAnswers } from '../hooks/use-answers.hook';
import { useWording } from '../hooks/use-wording.hook';

type PermissionAsk = Extract<Ask, { kind: 'permission' }>;
type QuestionsAsk = Extract<Ask, { kind: 'questions' }>;

/** O título de um pedido: o ícone de pedido e a frase. */
function Title({ children }: { readonly children: string }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Icon name="ask" size="small" tone="accent" />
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

/**
 * Perguntas do assistente: cada uma com o rótulo, o texto, as opções (uma, ou várias quando ela
 * deixa) e uma resposta escrita no lugar delas; responder quando todas têm resposta.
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
        <Stack align="stretch" gap="tiny" key={question.question}>
          {question.header !== '' && (
            <Text size="small" tone="faint">
              {question.header}
            </Text>
          )}
          <Text size="small">{question.question}</Text>
          {question.options.map((option) => (
            <Option
              description={option.description}
              key={option.label}
              label={option.label}
              onPress={() => state.choose(question, option.label)}
              selected={state.chosen[question.question]?.includes(option.label) ?? false}
            />
          ))}
          <TextField
            label={wording.otherAnswer}
            onChange={(text) => state.write(question, text)}
            value={state.other[question.question] ?? ''}
          />
        </Stack>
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
 * O pedido que o turno fez e espera a pessoa, no lugar da caixa de mensagem: uma permissão (permitir
 * uma vez, sempre neste chat, ou negar) ou perguntas com opções.
 */
export function AskComponent({
  pending,
  onAnswer,
}: {
  readonly pending: Pending;
  readonly onAnswer: (answer: Answer) => void;
}): ReactElement {
  const { ask } = pending;
  return (
    <InputBox>
      {ask.kind === 'permission' ? (
        <Permission ask={ask} onAnswer={onAnswer} />
      ) : (
        <Questions ask={ask} key={pending.id} onAnswer={onAnswer} />
      )}
    </InputBox>
  );
}
