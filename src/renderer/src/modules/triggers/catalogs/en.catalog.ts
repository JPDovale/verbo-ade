/** Os jeitos de dizer quando um gatilho dispara (os do editor). */
type Mode = 'hourly' | 'daily' | 'weekdays' | 'weekly' | 'custom' | 'pulls';

/** Os textos dos gatilhos e da página das automações. */
export interface Wording {
  readonly automations: string;
  readonly automationsHint: string;
  readonly triggers: string;
  readonly triggersHint: string;
  readonly noTriggers: string;
  readonly noProjects: string;
  readonly newTrigger: string;
  readonly editTrigger: (name: string) => string;
  readonly removeTrigger: (name: string) => string;
  readonly fireNow: (name: string) => string;
  /** O liga/desliga: o gatilho dispara nesta máquina. */
  readonly armed: string;
  readonly disarmed: string;
  readonly next: (when: string) => string;
  readonly noNext: string;
  readonly last: (when: string) => string;
  readonly late: string;
  readonly manual: string;
  readonly openRun: string;
  readonly name: string;
  readonly agent: string;
  readonly modes: Readonly<Record<Mode, string>>;
  readonly time: string;
  readonly cron: string;
  readonly timezone: string;
  readonly upcoming: string;
  /** A fila dos pull requests: como ela anda (no editor), em poucas palavras (na linha) e ligada. */
  readonly pullsHint: string;
  /** A seção da fila dos pull requests nas configurações do projeto, e o nome de um gatilho novo dela. */
  readonly pullsTitle: string;
  /** As contas da hospedagem que revisam a fila, aprovam e fazem o merge. */
  readonly reviewers: string;
  /** As branches de destino que a fila revisa; na linha, a fila só delas. */
  readonly bases: string;
  readonly pullsInto: (bases: string) => string;
  readonly pullsName: string;
  readonly pullsSummary: string;
  readonly watching: string;
  /** O pull request de uma execução. */
  readonly pullRun: (number: number, title: string) => string;
  readonly save: string;
  readonly cancel: string;
  readonly weekdays: readonly string[];
  /** Os dias da semana por extenso, de domingo a sábado, como entram na frase de toda semana. */
  readonly days: readonly string[];
  /** As frases de um horário conhecido, com a hora (`9:00`) e o dia já escritos. */
  readonly daily: (time: string) => string;
  readonly weekdaysAt: (time: string) => string;
  readonly weekly: (day: string, time: string) => string;
}

export const enCatalog: Wording = {
  automations: 'Automations',
  automationsHint:
    'Triggers of each project: a schedule, or the open pull requests, calling an agent. They live in .verbo/triggers and are versioned with the project; each person turns on the ones that run on their machine. A time missed while the machine was off runs as soon as it is back.',
  triggers: 'Triggers',
  triggersHint:
    'A schedule that calls this agent with its own instructions, in a new chat and a working copy of its own. Saved in .verbo/triggers, with the project; it runs on this machine only while it is on for you.',
  noTriggers: 'No trigger yet.',
  noProjects: 'Open a project to create triggers.',
  newTrigger: 'New trigger',
  editTrigger: (name) => `Edit ${name}`,
  removeTrigger: (name) => `Remove ${name}`,
  fireNow: (name) => `Run ${name} now`,
  armed: 'On for you, on this machine',
  disarmed: 'Off for you',
  next: (when) => `Next: ${when}`,
  noNext: 'No next time',
  last: (when) => `Last: ${when}`,
  late: 'late',
  manual: 'by hand',
  openRun: 'Open the chat',
  name: 'Name',
  agent: 'Agent',
  modes: {
    hourly: 'Every hour',
    daily: 'Every day',
    weekdays: 'Weekdays',
    weekly: 'Every week',
    custom: 'Cron',
    pulls: 'Pull requests',
  },
  time: 'Time (HH:MM)',
  cron: 'Cron expression (minute hour day month weekday)',
  timezone: 'Time zone',
  upcoming: 'Next times',
  pullsHint:
    'The agent reviews the open pull requests of the repository one at a time, oldest first, drafts too. One left waiting for a person does not hold the queue: answer in its conversation, in the sidebar, and the agent carries on from there. A new commit from someone else calls the agent again. Only the accounts listed review, approve and merge: the queue moves on a machine with one of them connected.',
  pullsSummary: 'Open pull requests, one at a time',
  reviewers: 'Accounts that review and merge (logins, comma separated)',
  bases: 'Only pull requests into these branches (comma separated; empty: all)',
  pullsInto: (bases) => `Open pull requests into ${bases}, one at a time`,
  pullsTitle: 'Pull request review',
  pullsName: 'Pull request review',
  watching: 'Watching the pull requests',
  pullRun: (number, title) => `#${String(number)} ${title}`,
  save: 'Save',
  cancel: 'Cancel',
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  daily: (time) => `Every day at ${time}`,
  weekdaysAt: (time) => `Weekdays at ${time}`,
  weekly: (day, time) => `Every ${day} at ${time}`,
};
