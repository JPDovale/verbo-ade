import type { ReactElement } from 'react';
import {
  ToolLine,
  type ToolLineProps,
} from '../../../design-system/primitives/tool-line.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useOpener, type Target } from '../hooks/use-opener.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';

type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;
type Line = Omit<ToolLineProps, 'onPress' | 'href'> & {
  readonly target?: Target | undefined;
  readonly href?: string | undefined;
};

/*
 * A primeira linha do que cada ferramenta do app responde (o resumo do resultado), como o servidor a
 * escreve: test-tools.service, sandboxes/tools.service e pull-tools.service.
 */
const RUN = /^Execução (\S+): (\w+)/;
const SANDBOX = /^Sandbox (.+) \(([^()]+)\), branch (.+): (\w+)$/;
const PULL = /^Pull request de (.+?)(?: para (.+?))?: (https?:\/\/\S+)$/;

/** A cor de como os testes ficaram: passaram, falharam, ainda andam ou pararam. */
const RUN_TONES: Readonly<Record<string, 'positive' | 'danger' | 'accent' | 'faint'>> = {
  passed: 'positive',
  failed: 'danger',
  error: 'danger',
  queued: 'accent',
  running: 'accent',
  cancelled: 'faint',
};

/** A cor de como o sandbox ficou: no ar, parado, caído, ou mudando. */
const SANDBOX_TONES: Readonly<Record<string, 'positive' | 'danger' | 'accent' | 'faint'>> = {
  running: 'positive',
  stopped: 'faint',
  failed: 'danger',
};

/** A ferramenta pelo fim do nome (os harnesses põem um prefixo do servidor MCP na frente). */
function verbOf(name: string): string {
  return name.split(/__|\./).at(-1) ?? name;
}

/** O id de uma execução que o agente pediu pelo id (para a faixa enquanto ela roda). */
function askedRun(input: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(input);
    if (typeof parsed !== 'object' || parsed === null || !('id' in parsed)) return undefined;
    return typeof parsed.id === 'string' ? parsed.id : undefined;
  } catch {
    return undefined;
  }
}

/** Como os testes ficaram, escrito e na cor (nada enquanto rodam). */
function runState(status: string | undefined, wording: Wording): ToolLineProps['state'] {
  if (status === undefined) return undefined;
  return { text: wording.own.testStates[status] ?? status, tone: RUN_TONES[status] ?? 'faint' };
}

/** Os testes: a execução, como ficou e abrir ela. */
function testsLine(
  tool: ToolEvent,
  result: ResultEvent | undefined,
  chat: string,
  wording: Wording,
): Line {
  const { own } = wording;
  const found = result === undefined ? null : RUN.exec(result.summary);
  if (result !== undefined && found === null)
    return { icon: 'test', title: own.tests, detail: result.summary, state: failure(wording) };
  const id = found?.[1] ?? askedRun(tool.input);
  const line = {
    icon: 'test',
    title: own.tests,
    detail: id,
    state: runState(found?.[2], wording),
  } as const;
  if (id === undefined) return line;
  return { ...line, hint: wording.evalOpenRun, target: { kind: 'test-run', id, chat } };
}

/** O que a faixa de um sandbox diz enquanto a ferramenta roda. */
function sandboxDoing(verb: string, wording: Wording): string {
  if (verb === 'sandbox_stop') return wording.own.sandboxStop;
  return verb === 'sandbox_status' ? wording.own.sandboxStatus : wording.own.sandboxStart;
}

/** Um sandbox: o nome, a branch, como ficou e abrir ele. */
function sandboxLine(verb: string, result: ResultEvent | undefined, wording: Wording): Line {
  const { own } = wording;
  if (result === undefined) return { icon: 'sandbox', title: sandboxDoing(verb, wording) };
  const found = SANDBOX.exec(result.summary);
  if (found === null)
    return {
      icon: 'sandbox',
      title: sandboxDoing(verb, wording),
      detail: result.summary,
      state: failure(wording),
    };
  const [, name = '', id = '', branch = '', status = ''] = found;
  return {
    icon: 'sandbox',
    title: name,
    detail: branch,
    state: { text: own.sandboxStates[status] ?? status, tone: SANDBOX_TONES[status] ?? 'accent' },
    hint: own.openSandbox,
    target: { kind: 'sandbox', id },
  };
}

/** Um pull request: o número, de onde para onde, e abrir no GitHub. */
function pullLine(result: ResultEvent | undefined, wording: Wording): Line {
  const { own } = wording;
  if (result === undefined) return { icon: 'pull', title: own.pullOpening };
  const found = PULL.exec(result.summary);
  if (found === null)
    return {
      icon: 'pull',
      title: own.pullOpening,
      detail: result.summary,
      state: failure(wording),
    };
  const [, head = '', base, url = ''] = found;
  const number = /\/pull\/(\d+)/.exec(url)?.[1];
  return {
    icon: 'pull',
    title: number === undefined ? url : own.pull(number),
    detail: base === undefined ? head : `${head} → ${base}`,
    state: { text: own.pullOpened, tone: 'positive' },
    hint: own.openPull,
    href: url,
  };
}

/** Uma ferramenta que falhou (ou respondeu algo que a faixa não sabe ler). */
function failure(wording: Wording): ToolLineProps['state'] {
  return { text: wording.own.failed, tone: 'danger' };
}

/** A faixa da ferramenta, pelo que ela é. */
function lineOf(
  tool: ToolEvent,
  result: ResultEvent | undefined,
  chat: string,
  wording: Wording,
): Line {
  const verb = verbOf(tool.name);
  if (verb.startsWith('sandbox_')) return sandboxLine(verb, result, wording);
  if (verb === 'open_pull_request') return pullLine(result, wording);
  return testsLine(tool, result, chat, wording);
}

/**
 * Uma ferramenta do próprio app que o agente usou, numa faixa da conversa, como a rodada dos evals:
 * subir, olhar ou parar um sandbox (o nome, a branch e se está no ar; abre o sandbox ao lado), rodar
 * os testes (a execução e como ficou; abre a execução ao lado) ou abrir um pull request (o número,
 * de onde para onde; abre no GitHub). Enquanto ela roda, o que está fazendo e o giro de carregando.
 */
export function OwnToolComponent({
  chat,
  tool,
  result,
}: {
  readonly chat: string;
  readonly tool: ToolEvent;
  readonly result: ResultEvent | undefined;
}): ReactElement {
  const wording = useWording();
  const { open } = useOpener();
  const { target, href, ...line } = lineOf(tool, result, chat, wording);
  const onPress = target === undefined || open === undefined ? undefined : () => open(target);
  return (
    <ToolLine
      {...line}
      hint={onPress === undefined && href === undefined ? undefined : line.hint}
      href={href}
      onPress={onPress}
    />
  );
}
