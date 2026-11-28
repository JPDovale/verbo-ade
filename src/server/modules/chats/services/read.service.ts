import { z } from 'zod';
import type { AppTool, Chat, ChatEvent } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

const readInput = z.object({
  conversation: z
    .string()
    .min(1)
    .describe('O id da conversa, como na lista (ou o que uma delegate devolveu).'),
  start: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe(
      'De que evento começar (0, sem ele); a resposta diz onde continuar, se ficou de fora.',
    ),
});

/** Quantas conversas a descrição mostra (as mais novas). */
const LISTED = 20;
/** O tanto de texto de uma resposta, antes de mandar continuar. */
const PAGE = 40_000;
/** O tanto da entrada de uma ferramenta e do resumo do resultado que aparece. */
const SHORT = 400;

/** Quem é a conversa: o agente dela, a sala ou a pessoa. */
function whoOf(chat: Chat): string {
  if (chat.subject === undefined) return 'chat da pessoa';
  return chat.subject.kind === 'agent'
    ? `agente ${chat.subject.slug}`
    : `sala ${chat.subject.slug}`;
}

/** Uma conversa na lista, numa linha. */
function listed(chat: Chat): string {
  const title = chat.title.trim() === '' ? 'sem título' : `"${chat.title.trim()}"`;
  const branch = chat.worktree === undefined ? '' : ` · branch ${chat.worktree.branch}`;
  const parent = chat.parent === undefined ? '' : ` · chamada por ${chat.parent}`;
  return `- \`${chat.id}\`: ${whoOf(chat)} — ${title}${branch}${parent} · ${chat.createdAt}`;
}

/** Um texto em uma linha, cortado. */
function short(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= SHORT ? line : `${line.slice(0, SHORT)}…`;
}

/** Uma mensagem ou um marco do turno (recebida, resposta, erro, retomada, fim); o resto, `null`. */
function talkOf(event: ChatEvent): string | null {
  switch (event.type) {
    case 'user':
      return `[${event.at}] mensagem recebida:\n${event.text}`;
    case 'text':
      return `[${event.at}] resposta:\n${event.text}`;
    case 'error':
      return `[${event.at}] erro: ${event.message}`;
    case 'resume':
      return `[${event.at}] turno retomado`;
    case 'end':
      return `[${event.at}] fim do turno: ${event.ok ? 'bem' : 'com erro'}`;
    default:
      return null;
  }
}

/** Uma ferramenta, o resultado dela ou uma rodada de evals; o resto, `null`. */
function workOf(event: ChatEvent): string | null {
  switch (event.type) {
    case 'tool':
      return `[${event.at}] → ${event.name}: ${short(event.input)}`;
    case 'result':
      return `[${event.at}] ← ${event.ok ? 'ok' : 'falhou'}: ${short(event.summary)}`;
    case 'evals': {
      const results = event.results.map(
        (result) => `${result.name} ${result.passed ? 'passou' : 'falhou'}`,
      );
      return `[${event.at}] evals, rodada ${String(event.round)} de ${String(event.of)}: ${results.join(', ')}`;
    }
    default:
      return null;
  }
}

/** Um evento do histórico, como o avaliador lê (o que não diz nada do trabalho fica de fora). */
function lineOf(event: ChatEvent): string | null {
  return talkOf(event) ?? workOf(event);
}

/** Os eventos a partir de `start`, até o tamanho de uma página, e onde continuar. */
function page(events: readonly ChatEvent[], start: number): { text: string; next: number | null } {
  const lines: string[] = [];
  let size = 0;
  for (let at = start; at < events.length; at += 1) {
    const event = events[at];
    const line = event === undefined ? null : lineOf(event);
    if (line !== null && size + line.length > PAGE && lines.length > 0)
      return { text: lines.join('\n'), next: at };
    if (line !== null) {
      lines.push(line);
      size += line.length + 1;
    }
  }
  return { text: lines.join('\n'), next: null };
}

/**
 * A ferramenta `read_conversation` de um chat num projeto: lê o histórico de outra conversa do mesmo
 * projeto (a da pessoa, a de um agente, de uma tarefa que já terminou), com as mensagens, as
 * ferramentas e os resultados, os evals e os fins de turno com a hora, em páginas. É como um
 * avaliador julga uma execução. Fora de um projeto, ou sem outra conversa nele, nenhuma.
 */
export class ReadService {
  constructor(private readonly transcripts: TranscriptsRepository) {}

  execute(chat: Chat): AppTool | null {
    if (chat.project === undefined) return null;
    const archive = this.transcripts.list();
    if (!archive.ok) return null;
    const others = archive.value.chats.filter(
      (other) => other.id !== chat.id && other.project === chat.project,
    );
    if (others.length === 0) return null;
    return {
      name: 'read_conversation',
      description: [
        'Lê o histórico de outra conversa deste projeto (a da pessoa ou a de um agente): as mensagens, as ferramentas usadas com o resultado de cada uma, as rodadas de evals e o fim de cada turno, com a hora. Para julgar uma execução, leia a conversa de quem pediu e a de cada agente que trabalhou nela. Uma conversa longa vem em páginas: continue pelo start que a resposta disser.',
        `Conversas do projeto, das mais novas para as mais antigas:\n${others.slice(0, LISTED).map(listed).join('\n')}`,
      ].join('\n\n'),
      input: readInput,
      start: (input) => {
        const parsed = readInput.safeParse(input);
        if (!parsed.success) return Promise.resolve('Diga a conversa (conversation).');
        return Promise.resolve(this.read(chat, parsed.data.conversation, parsed.data.start ?? 0));
      },
    };
  }

  /** O histórico de uma conversa do projeto, a partir do evento dado. */
  private read(chat: Chat, id: string, start: number): string {
    const other = this.transcripts.read(id);
    if (!other.ok || other.value.project !== chat.project || other.value.id === chat.id)
      return `A conversa ${id} não é de outra conversa deste projeto: veja a lista na descrição.`;
    const events = this.transcripts.events(other.value);
    if (!events.ok) return `O histórico de ${id} não se lê: ${events.error.message}`;
    const { text, next } = page(events.value, start);
    const head = listed(other.value).replace(/^- /, '');
    const more =
      next === null
        ? ''
        : `\n\n(continua: start ${String(next)} de ${String(events.value.length)} eventos)`;
    return `${head}\n\n${text === '' ? '(sem eventos a partir daqui)' : text}${more}`;
  }
}
