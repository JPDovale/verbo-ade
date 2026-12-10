import { enCatalog as texts } from '../../language/catalogs/en.catalog';

/** Os textos da fila de comandos de um projeto. */
export interface Wording {
  readonly title: string;
  readonly of: (name: string) => string;
  readonly concurrency: string;
  readonly queued: string;
  readonly queuedHint: string;
  /** O campo de um padrão novo, e o x de tirar um. */
  readonly newPattern: string;
  readonly removePattern: (pattern: string) => string;
  /** Os números do topo: quantos rodam e quantos esperam agora. */
  readonly running: string;
  readonly waiting: string;
  readonly save: string;
  readonly saved: string;
  readonly idle: string;
  /** A marca de um comando que espera só o limite de comandos da máquina (a fila do projeto tem vaga). */
  readonly machine: string;
  /** Quantos rodam e quantos esperam (já formatados), numa frase curta. */
  readonly line: (running: string, waiting: string) => string;
}

export const enCatalog: Wording = {
  title: 'Command queue',
  of: (name) => `Command queue of ${name}`,
  concurrency: 'Running together',
  queued: 'Commands that wait their turn',
  queuedHint: 'A piece of the command; * matches anything.',
  newPattern: 'New pattern (Enter adds it)',
  removePattern: (pattern) => `Remove ${pattern}`,
  running: 'Running',
  waiting: 'Waiting',
  save: 'Save',
  saved: 'Saved. It holds from the next command on.',
  idle: 'No command in the queue now.',
  machine: 'machine',
  line: (running, waiting) =>
    `${running} ${texts.states.running}, ${waiting} ${texts.states.waiting}`,
};
