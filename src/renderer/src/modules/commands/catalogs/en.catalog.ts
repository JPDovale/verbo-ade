import { enCatalog as texts } from '../../language/catalogs/en.catalog';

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
  readonly idle: string;
  /** Quantos rodam e quantos esperam (já formatados), numa frase curta. */
  readonly line: (running: string, waiting: string) => string;
}

export const enCatalog: Wording = {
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
  idle: 'No command in the queue now.',
  line: (running, waiting) =>
    `${running} ${texts.states.running}, ${waiting} ${texts.states.waiting}`,
};
