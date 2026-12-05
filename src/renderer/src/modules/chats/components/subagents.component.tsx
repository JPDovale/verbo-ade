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

/** Uma parte numa linha: o estado, a marca do provedor, o nome e o modelo; pressionar abre o chat dela ao lado. */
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
  const provider = chat?.runtime.provider ?? asked.provider;
  const status = chat && helpers?.statusOf(chat);
  return (
    <ProcessLine
      label={
        chat
          ? wording.openHelper(asked.label, chat.runtime.model)
          : wording.helperWaiting(asked.label)
      }
      onPress={chat && helpers && (() => helpers.open(chat.id))}
    >
      <State result={result} status={status} />
      {provider ? (
        <Brand name={provider} size="mini" />
      ) : (
        <Icon name="agents" size="tiny" tone="faint" />
      )}
      <Text inline size="small" tone="muted">
        {asked.label}
      </Text>
      {chat && (
        <Text inline size="small" tone="faint">
          {chat.runtime.model}
        </Text>
      )}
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
 * linha, como um comando, com o estado dele ao vivo (rodando, esperando a pessoa, terminado), a marca
 * do provedor, a parte que ele faz e o modelo. Pressionar uma linha abre o chat do subagente ao lado,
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
