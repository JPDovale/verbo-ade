import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import {
  ToolLine,
  type ToolLineProps,
} from '../../../design-system/primitives/tool-line.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import type { BackgroundCommand } from '../../../../../shared/schemas/command.schema';
import { useBackground } from '../hooks/use-background.hook';
import { useLibrary, type Library } from '../hooks/use-library.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';

type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;
type State = ToolLineProps['state'];
type Words = Wording['background'];

/**
 * A primeira linha do que a `background_start` responde, como o servidor a escreve
 * (background-tools.service).
 */
const STARTED = /^Comando em background (\S+): /;

/** O que a faixa sabe de onde o comando roda: a lista do chat, a máquina e o título do chat. */
interface Place {
  readonly commands: readonly BackgroundCommand[] | undefined;
  readonly machine: string | undefined;
  readonly chat: string | undefined;
}

/** O comando que o agente pediu (para a faixa antes da resposta, e se ele sumiu da lista). */
function asked(input: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(input);
    if (typeof parsed !== 'object' || parsed === null || !('command' in parsed)) return undefined;
    return typeof parsed.command === 'string' ? parsed.command : undefined;
  } catch {
    return undefined;
  }
}

/** O título do chat de onde o comando veio (sem a lista dos chats, nenhum). */
function titleOf(state: Library['state'], chat: string, untitled: string): string | undefined {
  if (state.status !== 'ready') return undefined;
  const found = state.chats.find((one) => one.id === chat);
  return found === undefined ? undefined : found.title.trim() || untitled;
}

/** Como um comando da lista está, escrito e na cor. */
function stateOf(command: BackgroundCommand, words: Words): State {
  if (command.status === 'running') return { text: words.running, tone: 'accent' };
  if (command.status === 'stopped')
    return {
      text: command.stoppedBy === 'person' ? words.stoppedByPerson : words.stoppedByAgent,
      tone: 'faint',
    };
  if (command.code === null) return { text: words.signaled, tone: 'danger' };
  return {
    text: words.exited(String(command.code)),
    tone: command.code === 0 ? 'positive' : 'danger',
  };
}

/** O comando, a máquina (quando se sabe) e o chat, ao lado do título. */
function detailOf(command: string | undefined, place: Place, words: Words): string {
  return [
    command,
    place.machine === undefined ? undefined : words.machine(place.machine),
    place.chat === undefined ? undefined : words.chat(place.chat),
  ]
    .filter((part) => part !== undefined)
    .join(' · ');
}

/**
 * A faixa de um comando iniciado: como ele está (o giro, enquanto a lista não chega; fora dela, o
 * servidor reiniciou e ele não está mais nesta máquina).
 */
function startedLine(
  id: string,
  command: string | undefined,
  place: Place,
  words: Words,
): { readonly line: ToolLineProps; readonly running: boolean } {
  const listed = place.commands?.find((one) => one.id === id);
  const gone = { text: words.gone, tone: 'faint' } as const;
  const state = listed === undefined ? gone : stateOf(listed, words);
  return {
    line: {
      icon: 'terminal',
      title: words.title,
      detail: detailOf(listed?.command ?? command, place, words),
      state: place.commands === undefined ? undefined : state,
    },
    running: listed?.status === 'running',
  };
}

/**
 * Um comando que o agente deixou rodando em background, numa faixa da conversa, como as outras
 * ferramentas do app: o comando, a máquina em que roda, o chat de onde veio e como está agora
 * (rodando, terminado com o código, parado e por quem, ou fora da máquina, depois que o servidor
 * reiniciou), relido quando o servidor avisa. Enquanto roda, o botão de parar. Enquanto a ferramenta
 * não responde, o giro de carregando; se ela falhou, o que ela disse.
 */
export function BackgroundComponent({
  chat,
  tool,
  result,
}: {
  readonly chat: string;
  readonly tool: ToolEvent;
  readonly result: ResultEvent | undefined;
}): ReactElement {
  const wording = useWording();
  const words = wording.background;
  const { commands, machine, halt } = useBackground(chat);
  const { state } = useLibrary();
  const command = asked(tool.input);
  if (result === undefined)
    return <ToolLine detail={command} icon="terminal" title={words.starting} />;
  const id = STARTED.exec(result.summary)?.[1];
  if (id === undefined)
    return (
      <ToolLine
        detail={result.summary}
        icon="terminal"
        state={{ text: wording.own.failed, tone: 'danger' }}
        title={words.title}
      />
    );
  const place = { commands, machine, chat: titleOf(state, chat, wording.untitled) };
  const { line, running } = startedLine(id, command, place, words);
  return (
    <Stack direction="row" gap="small">
      <ToolLine {...line} />
      {running && (
        <Button icon="stop" onPress={() => void halt(id)} variant="quiet">
          {words.stop}
        </Button>
      )}
    </Stack>
  );
}
