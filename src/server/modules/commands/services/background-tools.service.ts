import { z } from 'zod';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { BackgroundCommand } from '../../../../shared/schemas/command.schema';
import {
  autonomyOf,
  settingOf,
  type HarnessDescriptor,
  type Runtime,
} from '../../../../shared/schemas/harness.schema';
import type { Reading } from '../repositories/background.repository';
import type { BackgroundService } from './background.service';
import type { HaltService } from './halt.service';
import type { OutputService } from './output.service';
import type { StartService } from './start.service';

/** Os harnesses que a montagem registrou, pelo que cada um declara de si. */
export interface HarnessesPort {
  readonly descriptors: readonly HarnessDescriptor[];
}

/** A leitura dos comandos de um chat: a saída de um e a lista deles. */
export interface ReadersPort {
  readonly output: OutputService;
  readonly listing: BackgroundService;
}

/** A entrada da `background_start`. */
const startInput = z.object({
  command: z
    .string()
    .min(1)
    .describe(
      'A linha do shell a rodar em background (um dev server, um watcher, um build longo).',
    ),
  path: z
    .string()
    .min(1)
    .optional()
    .describe(
      'A pasta onde rodar (o caminho absoluto de uma worktree do mesmo projeto); sem ela, a pasta desta conversa.',
    ),
});

/** A entrada da `background_output`. */
const outputInput = z.object({
  id: z
    .string()
    .min(1)
    .optional()
    .describe(
      'O id do comando, como a background_start devolveu; sem ele, a lista dos desta conversa.',
    ),
  all: z
    .boolean()
    .optional()
    .describe(
      'Tudo o que está guardado (até 1000 linhas), não só o que chegou desde a última leitura.',
    ),
});

/** A entrada da `background_stop`. */
const stopInput = z.object({
  id: z.string().min(1).describe('O id do comando, como a background_start devolveu.'),
});

/** Como o comando está, em uma palavra (a do estado) e o que a completa. */
function stateOf(command: BackgroundCommand): string {
  if (command.status === 'running') return 'running';
  if (command.status === 'stopped')
    return `stopped (parado ${command.stoppedBy === 'person' ? 'pela pessoa' : 'pelo agente'})`;
  return command.code === null
    ? 'exited (encerrado por um sinal)'
    : `exited (código ${String(command.code)})`;
}

/** O começo de toda resposta sobre um comando: o id e o estado, e depois o comando. */
function headOf(command: BackgroundCommand): string[] {
  return [
    `Comando em background ${command.id}: ${stateOf(command)}`,
    `Comando: ${command.command}`,
  ];
}

/** O que contar de uma leitura: o estado, as linhas que saíram pelo teto e as novas (ou nenhuma). */
function report({ command, lines, partial, dropped }: Reading, all: boolean): string {
  const out = [...lines, ...(partial === undefined ? [] : [partial])];
  const lost =
    dropped === 0
      ? []
      : [
          `(${String(dropped)} linha(s) mais antiga(s) saíram do limite de 1000 antes desta leitura.)`,
        ];
  const said =
    out.length === 0
      ? [all ? 'Nenhuma linha guardada.' : 'Nenhuma linha nova desde a última leitura.']
      : [`Saída (${String(out.length)} linha(s)${all ? '' : ' nova(s)'}):`, ...out];
  return [...headOf(command), ...lost, ...said].join('\n');
}

/** A lista dos comandos do chat, um por linha. */
function listOf(commands: readonly BackgroundCommand[]): string {
  if (commands.length === 0) return 'Esta conversa não tem comandos em background.';
  const lines = commands.map((one) => `- ${one.id}: ${one.command} (${stateOf(one)})`);
  return ['Comandos em background desta conversa:', ...lines].join('\n');
}

/** Os níveis de autonomia em que o chat roda shell sem perguntar. */
const FREE: readonly string[] = ['auto', 'full'];

/**
 * O runtime tem exatamente as escolhas de um nível livre do harness (as que um runtime traduzido para
 * ele recebe): no Codex, sem aprovação no `workspace-write` é o `auto`, mesmo que a leitura do nível
 * o conte como `edits` (a entrada dele, sem condição, vem antes).
 */
function chosen(harness: HarnessDescriptor, runtime: Runtime): boolean {
  return harness.autonomy.some(
    (entry) =>
      FREE.includes(entry.level) &&
      Object.entries(entry.settings).every(([key, value]) => {
        const setting = harness.settings.find((one) => one.key === key);
        return setting !== undefined && settingOf(runtime, setting) === value;
      }),
  );
}

/**
 * O chat roda shell sem perguntar: a autonomia dele é `auto` ou `full` no harness (ou ele tem as
 * escolhas de um desses níveis), e a ferramenta de shell do harness não está entre as que ele recusa.
 */
function free(harness: HarnessDescriptor, runtime: Runtime): boolean {
  if (!FREE.includes(autonomyOf(harness, runtime)) && !chosen(harness, runtime)) return false;
  const denied = harness.rules === undefined ? undefined : runtime[harness.rules.deny];
  return !harness.shell.some((tool) => Array.isArray(denied) && denied.includes(tool));
}

/**
 * As ferramentas de comandos em background de um chat (inclusive de um subagente): `background_start`
 * inicia um comando longo que segue rodando depois do turno (fora da fila de comandos, no limite da
 * máquina), `background_output` lê o que ele escreveu desde a última leitura (ou lista os do chat) e
 * `background_stop` o para. Só num chat que roda shell sem perguntar (`auto` ou `full`, com o shell
 * liberado); fora dele, nenhuma.
 */
export class BackgroundToolsService {
  constructor(
    private readonly start: StartService,
    private readonly halt: HaltService,
    private readonly readers: ReadersPort,
    private readonly harnesses: HarnessesPort,
  ) {}

  execute(chat: Chat): AppTool[] {
    const harness = this.harnesses.descriptors.find((one) => one.id === chat.runtime.provider);
    if (harness === undefined || !free(harness, chat.runtime)) return [];
    return [this.starting(chat), this.reading(chat), this.stopping(chat)];
  }

  private starting(chat: Chat): AppTool {
    return {
      name: 'background_start',
      description:
        'Inicia um comando de shell em background (um dev server, um watcher, um build longo) e volta na hora, com o id dele: o comando segue rodando depois deste turno, até terminar, ser parado com background_stop ou esta conversa ser arquivada. Roda na pasta desta conversa (ou noutra worktree do mesmo projeto, em path), com o ambiente do servidor, sem prazo e sem passar pela fila de comandos do projeto. Leia a saída com background_output. Use para o que não termina sozinho ou demora; um comando curto roda direto no shell.',
      input: startInput,
      start: async (input) => {
        const parsed = startInput.safeParse(input);
        if (!parsed.success) return 'Diga o comando a rodar em background.';
        const started = await this.start.execute({
          chat: chat.id,
          command: parsed.data.command,
          home: chat.worktree?.path ?? chat.project,
          path: parsed.data.path,
        });
        if (!started.ok) return started.error.message;
        const { id, cwd } = started.value;
        return [
          ...headOf(started.value),
          `Pasta: ${cwd}`,
          `Leia a saída com background_output (id: ${id}) e pare com background_stop (id: ${id}).`,
        ].join('\n');
      },
    };
  }

  private reading(chat: Chat): AppTool {
    return {
      name: 'background_output',
      description:
        'Lê a saída de um comando em background desta conversa (pelo id que a background_start devolveu): o estado dele e as linhas que chegaram desde a última leitura (com all: true, tudo o que está guardado, até as últimas 1000 linhas). Sem id, lista os comandos em background desta conversa, com o estado de cada um.',
      input: outputInput,
      start: (input) => {
        const parsed = outputInput.safeParse(input);
        const { id, all = false } = parsed.success ? parsed.data : {};
        if (id === undefined) return Promise.resolve(listOf(this.readers.listing.execute(chat.id)));
        const read = this.readers.output.execute(chat.id, id, all);
        return Promise.resolve(read.ok ? report(read.value, all) : read.error.message);
      },
    };
  }

  private stopping(chat: Chat): AppTool {
    return {
      name: 'background_stop',
      description:
        'Para um comando em background desta conversa (pelo id): ele e tudo o que ele abriu (o grupo de processos inteiro). Devolve o estado final; um que já terminou volta como está.',
      input: stopInput,
      start: async (input) => {
        const parsed = stopInput.safeParse(input);
        if (!parsed.success) return 'Diga o id do comando.';
        const stopped = await this.halt.execute(parsed.data.id, { by: 'agent', chat: chat.id });
        return stopped.ok ? headOf(stopped.value).join('\n') : stopped.error.message;
      },
    };
  }
}
