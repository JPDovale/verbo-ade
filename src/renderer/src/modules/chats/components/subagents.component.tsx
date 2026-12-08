import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { ProcessLine } from '../../../design-system/primitives/process-line.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import {
  subagentsCallSchema,
  type Chat,
  type ChatEvent,
} from '../../../../../shared/schemas/chat.schema';
import { useRuntimeLabel, type RuntimeLabel } from '../../agents/hooks/use-runtime-label.hook';
import { useHelpers, type Helpers } from '../hooks/use-helpers.hook';
import type { Status } from '../hooks/use-status.hook';
import { useWording } from '../hooks/use-wording.hook';
import { MarkComponent } from './mark.component';
import { ToolComponent } from './tool.component';

type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

/** Uma parte que a chamada passou a um subagente: o nome dela e, ao continuar um, o id dele. */
interface Asked {
  readonly label: string;
  readonly conversation: string | undefined;
  readonly provider: Chat['runtime']['provider'] | undefined;
}

/**
 * As partes da chamada, pela entrada dela. Enquanto a entrada ainda chega (cortada no meio), só os
 * nomes que já vieram inteiros.
 */
function askedOf(input: string): Asked[] {
  const parsed = subagentsCallSchema.safeParse(readJson(input));
  if (parsed.success)
    return parsed.data.subagents.map(({ label, conversation, provider }) => ({
      label,
      conversation,
      provider,
    }));
  return [...input.matchAll(/"label"\s*:\s*"([^"]*)"/g)].map((match) => ({
    label: (match[1] ?? '').trim(),
    conversation: undefined,
    provider: undefined,
  }));
}

/** A entrada lida como JSON (nada, se ainda não é um). */
function readJson(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return undefined;
  }
}

/**
 * O chat de cada parte: o que ela continua ou, nova, o subagente com o nome dela que quem chamou abriu
 * durante a chamada (cada um uma vez, do mais velho ao mais novo). Nenhum: ainda não abriu.
 */
function chatsOf(
  caller: string,
  { tool, result }: Pick<SubagentsProps, 'tool' | 'result'>,
  asked: readonly Asked[],
  chats: readonly Chat[],
): (Chat | undefined)[] {
  const opened = chats
    .filter(
      ({ subagent, createdAt }) =>
        subagent?.caller === caller &&
        createdAt >= tool.at &&
        (result === undefined || createdAt <= result.at),
    )
    .toSorted((one, other) => one.createdAt.localeCompare(other.createdAt));
  const taken = new Set<string>();
  return asked.map(({ label, conversation }) => {
    const found =
      conversation === undefined
        ? opened.find((chat) => !taken.has(chat.id) && chat.subagent?.label === label)
        : chats.find((chat) => chat.id === conversation);
    if (found) taken.add(found.id);
    return found;
  });
}

/** Como um subagente está: trabalhando, esperando a pessoa ou terminado. */
function State({
  status,
  result,
}: {
  readonly status: Status | undefined;
  readonly result: ResultEvent | undefined;
}): ReactElement {
  if (status === 'approval' || status === 'question') return <MarkComponent status={status} />;
  const finished = status === undefined ? result !== undefined : status !== 'working';
  if (!finished) return <Icon name="loading" size="tiny" tone="faint" />;
  return result?.ok === false && status === undefined ? (
    <Icon name="close" size="tiny" tone="danger" />
  ) : (
    <Icon name="ok" size="tiny" tone="positive" />
  );
}

/** O modelo e o esforço com que o subagente roda, pelo nome que o harness dá ao modelo. */
function runtimeOf(chat: Chat, label: RuntimeLabel): string {
  return label.summaryOf({ ...chat.runtime, model: label.modelOf(chat.runtime.model) });
}

/**
 * Uma parte numa faixa: o ícone de subagente, o nome da parte, a marca do provedor, o modelo e o
 * esforço, o estado ao vivo e, pressionada, abre o chat dela ao lado, como na barra lateral.
 */
function Part({
  asked,
  chat,
  result,
  helpers,
}: {
  readonly asked: Asked;
  readonly chat: Chat | undefined;
  readonly result: ResultEvent | undefined;
  readonly helpers: Helpers | undefined;
}): ReactElement {
  const wording = useWording();
  const label = useRuntimeLabel();
  const provider = chat?.runtime.provider ?? asked.provider;
  const status = chat && helpers?.statusOf(chat);
  const running = chat && runtimeOf(chat, label);
  return (
    <ProcessLine
      hint={wording.openSubagent}
      label={
        running ? wording.openHelper(asked.label, running) : wording.helperWaiting(asked.label)
      }
      detail={running}
      onPress={chat && helpers && (() => helpers.open(chat.id))}
      state={<State result={result} status={status} />}
    >
      <Icon name="agents" size="small" tone="faint" />
      <Text inline>{asked.label}</Text>
      {provider && <Brand name={provider} size="mini" />}
    </ProcessLine>
  );
}

export interface SubagentsProps {
  /** O id do chat que chamou. */
  readonly chat: string;
  /** A chamada da `run_subagents`. */
  readonly tool: ToolEvent;
  /** O resultado, quando todos já responderam. */
  readonly result: ResultEvent | undefined;
}

/**
 * Uma chamada da `run_subagents` na conversa, como processos que rodam à parte: cada subagente numa
 * faixa, com a parte que ele faz, a marca do provedor, o modelo e o esforço e o estado dele ao vivo
 * (rodando, esperando a pessoa, terminado). Pressionar uma linha abre o chat do subagente ao lado,
 * com a conversa dele inteira; a conversa de quem chamou não muda de forma. Antes de alguma parte
 * chegar inteira, a chamada é um comando como os outros.
 */
export function SubagentsComponent({ chat, tool, result }: SubagentsProps): ReactElement {
  const { helpers } = useHelpers();
  const asked = askedOf(tool.input);
  // Sem nenhuma parte legível ainda, a chamada aparece como um comando qualquer.
  if (asked.length === 0) return <ToolComponent chat={chat} result={result} tool={tool} />;
  const chats = chatsOf(chat, { tool, result }, asked, helpers?.chats ?? []);
  return (
    <Stack align="stretch" gap="none">
      {asked.map((part, index) => (
        <Part
          asked={part}
          chat={chats[index]}
          helpers={helpers}
          key={`${String(index)}-${part.label}`}
          result={result}
        />
      ))}
    </Stack>
  );
}
