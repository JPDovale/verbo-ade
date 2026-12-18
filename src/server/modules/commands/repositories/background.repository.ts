import { commandsEvents } from '../../../../shared/contracts/commands.contract';
import { plain } from '../../../../shared/kernel/terminal';
import type { BackgroundCommand } from '../../../../shared/schemas/command.schema';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Quantas linhas da saída de um comando ficam guardadas: passou disso, as mais antigas saem. */
const KEEP = 1000;

/** Até onde uma linha vai: o resto vira `…`. */
const WIDTH = 2000;

/** Quantos comandos terminados a máquina guarda (o mais antigo sai). */
const ENDED = 50;

/**
 * O tanto do pedaço sem quebra de linha que fica guardado (com as cores): uma linha que não acaba
 * nunca não enche a memória, e o que se mostra dela (as primeiras `WIDTH` letras) já está aqui.
 */
const PARTIAL = 4 * WIDTH;

/** As quebras de linha; um `\r` no fim pode ser a metade de um `\r\n` e espera o próximo pedaço. */
const BREAKS = /\r\n|\r(?!$)|\n/;

/** Um comando na memória: o estado, a saída guardada e até onde o chat dele já leu. */
interface Entry {
  command: BackgroundCommand;
  readonly process: Supervised;
  /** As últimas linhas completas, já limpas. */
  lines: string[];
  /** Quantas linhas completas chegaram desde o começo (as guardadas são as últimas). */
  total: number;
  /** O pedaço do fim, ainda sem quebra de linha (como chegou). */
  partial: string;
  /** Até que linha (contando desde o começo) o chat já leu. */
  cursor: number;
  /** Quem pediu para parar, enquanto ele ainda não terminou. */
  stopping: BackgroundCommand['stoppedBy'];
  /** A ordem em que terminou (0: ainda roda). */
  ended: number;
}

/** O que uma leitura devolve: o comando, as linhas e quantas saíram pelo teto antes de serem lidas. */
export interface Reading {
  readonly command: BackgroundCommand;
  readonly lines: readonly string[];
  /** O pedaço do fim ainda sem quebra de linha (volta inteiro quando se completa). */
  readonly partial: string | undefined;
  readonly dropped: number;
}

/** A linha limpa (sem as cores do terminal) e cortada na largura. */
function clean(text: string): string {
  const line = plain(text).replace(/\n+$/, '');
  return line.length > WIDTH ? `${line.slice(0, WIDTH)}…` : line;
}

/**
 * Os comandos em background desta vida do servidor, só na memória: ao subir, a lista começa vazia
 * (o supervisor colhe os grupos que sobraram de uma queda). Cada um guarda as últimas 1000 linhas da
 * saída e até onde o chat dele já leu; a máquina guarda os 50 terminados mais recentes. Cada início,
 * fim e parada é avisado aos clientes (`commands:background` do chat), não cada linha.
 */
export class BackgroundRepository {
  private readonly entries = new Map<string, Entry>();
  /** Quantos terminaram até agora (a ordem dos terminados). */
  private finished = 0;

  constructor(private readonly transport?: TransportProvider) {}

  /** Anota um comando que acabou de começar. */
  add(command: BackgroundCommand, process: Supervised): void {
    this.entries.set(command.id, {
      command,
      process,
      lines: [],
      total: 0,
      partial: '',
      cursor: 0,
      stopping: undefined,
      ended: 0,
    });
    this.told(command.chat);
  }

  /** Um pedaço da saída: as linhas completas entram (limpas e cortadas); o resto espera a quebra. */
  append(id: string, text: string): void {
    const entry = this.entries.get(id);
    if (entry === undefined) return;
    const parts = `${entry.partial}${text}`.split(BREAKS);
    entry.partial = (parts.pop() ?? '').slice(0, PARTIAL);
    const lines = [...entry.lines, ...parts.map(clean)];
    entry.total += parts.length;
    entry.lines = lines.slice(Math.max(0, lines.length - KEEP));
  }

  /** Anota quem pediu para parar: quando o comando terminar, ele fica parado por esse alguém. */
  stopping(id: string, by: NonNullable<BackgroundCommand['stoppedBy']>): void {
    const entry = this.entries.get(id);
    if (entry !== undefined && entry.command.status === 'running') entry.stopping = by;
  }

  /**
   * O comando terminou: parado (por quem pediu) ou terminado sozinho, com o código. Um que já tinha
   * terminado fica como estava. Passou do teto de terminados, o mais antigo sai.
   */
  finish(id: string, code: number | null, endedAt: string): BackgroundCommand | undefined {
    const entry = this.entries.get(id);
    if (entry === undefined || entry.command.status !== 'running') return entry?.command;
    const stoppedBy = entry.stopping;
    entry.command = {
      ...entry.command,
      status: stoppedBy === undefined ? 'exited' : 'stopped',
      code,
      endedAt,
      ...(stoppedBy === undefined ? {} : { stoppedBy }),
    };
    this.finished += 1;
    entry.ended = this.finished;
    this.trim();
    this.told(entry.command.chat);
    return entry.command;
  }

  find(id: string): BackgroundCommand | undefined {
    return this.entries.get(id)?.command;
  }

  /** O processo de um comando que ainda roda (nenhum, terminado ou desconhecido). */
  running(id: string): Supervised | undefined {
    const entry = this.entries.get(id);
    return entry?.command.status === 'running' ? entry.process : undefined;
  }

  /** Os comandos de um chat, dos mais novos aos mais antigos. */
  list(chat: string): BackgroundCommand[] {
    return [...this.entries.values()]
      .map((entry) => entry.command)
      .filter((command) => command.chat === chat)
      .toReversed();
  }

  /** Os ids dos comandos dos chats dados (todos, sem eles). */
  ids(chats?: readonly string[]): string[] {
    return [...this.entries.values()]
      .filter((entry) => chats === undefined || chats.includes(entry.command.chat))
      .map((entry) => entry.command.id);
  }

  /** Quantos rodam agora na máquina, somando todos os chats. */
  count(): number {
    return [...this.entries.values()].filter((entry) => entry.command.status === 'running').length;
  }

  /**
   * A saída de um comando: as linhas novas desde a última leitura (com `all`, todas as guardadas) e
   * o pedaço sem quebra de linha do fim; a leitura anda até a última linha completa.
   */
  read(id: string, all: boolean): Reading | undefined {
    const entry = this.entries.get(id);
    if (entry === undefined) return undefined;
    const first = entry.total - entry.lines.length;
    const from = all ? first : Math.max(entry.cursor, first);
    const dropped = all ? first : Math.max(0, first - entry.cursor);
    entry.cursor = entry.total;
    return {
      command: entry.command,
      lines: entry.lines.slice(from - first),
      partial: entry.partial === '' ? undefined : clean(entry.partial),
      dropped,
    };
  }

  /** Esquece um comando (o chat saiu): ele some da lista. */
  forget(id: string): void {
    const chat = this.entries.get(id)?.command.chat;
    if (!this.entries.delete(id) || chat === undefined) return;
    this.told(chat);
  }

  /** Só os terminados mais recentes ficam; os outros saem, o mais antigo primeiro. */
  private trim(): void {
    const ended = [...this.entries.values()]
      .filter((entry) => entry.command.status !== 'running')
      .toSorted((one, other) => one.ended - other.ended);
    for (const entry of ended.slice(0, Math.max(0, ended.length - ENDED)))
      this.entries.delete(entry.command.id);
  }

  private told(chat: string): void {
    this.transport?.publish(commandsEvents.background, { chat }, chat);
  }
}
