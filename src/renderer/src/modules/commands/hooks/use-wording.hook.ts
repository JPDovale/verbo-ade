import type { CommandLane } from '../../../../../shared/schemas/command.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da fila de comandos de um projeto. */
export interface Wording {
  readonly title: string;
  readonly of: (name: string) => string;
  readonly hint: string;
  readonly concurrency: string;
  readonly concurrencyHint: string;
  readonly queued: string;
  readonly queuedHint: string;
  readonly example: string;
  readonly save: string;
  readonly saved: string;
  readonly running: string;
  readonly waiting: string;
  readonly idle: string;
  /** Quantos rodam e quantos esperam, numa frase curta. */
  readonly line: (lane: CommandLane) => string;
}

const EN: Wording = {
  title: 'Command queue',
  of: (name) => `Command queue of ${name}`,
  hint: 'Shell commands of the agents that match a pattern wait their turn here, so heavy ones do not run on top of each other. Other commands run at once. This queue is not the test queue.',
  concurrency: 'Running together',
  concurrencyHint: 'How many queued commands of this project run at the same time.',
  queued: 'Commands that wait their turn',
  queuedHint:
    'One pattern per line: a piece of the command, with * for anything. Saved in .verbo/commands.yaml.',
  example: 'pnpm test*\nvitest\nplaywright',
  save: 'Save',
  saved: 'Saved. It holds from the next command on.',
  running: 'Running',
  waiting: 'Waiting',
  idle: 'No command in the queue now.',
  line: ({ running, waiting }) =>
    `${String(running.length)} running, ${String(waiting.length)} waiting`,
};

const PT: Wording = {
  title: 'Fila de comandos',
  of: (name) => `Fila de comandos de ${name}`,
  hint: 'Os comandos de shell dos agentes que casam com um padrão esperam a vez aqui, para os pesados não rodarem uns em cima dos outros. Os outros rodam na hora. Esta fila não é a dos testes.',
  concurrency: 'Rodam juntos',
  concurrencyHint: 'Quantos comandos da fila deste projeto rodam ao mesmo tempo.',
  queued: 'Comandos que esperam a vez',
  queuedHint:
    'Um padrão por linha: um trecho do comando, com * valendo qualquer coisa. Fica em .verbo/commands.yaml.',
  example: 'pnpm test*\nvitest\nplaywright',
  save: 'Salvar',
  saved: 'Salvo. Vale a partir do próximo comando.',
  running: 'Rodando',
  waiting: 'Esperando',
  idle: 'Nenhum comando na fila agora.',
  line: ({ running, waiting }) =>
    `${String(running.length)} rodando, ${String(waiting.length)} esperando`,
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos da fila de comandos, no idioma da interface. */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
