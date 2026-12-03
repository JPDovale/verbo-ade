import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { Mode } from './use-draft.hook';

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
  readonly running: string;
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
  readonly save: string;
  readonly cancel: string;
  readonly weekdays: readonly string[];
  /** O horário de uma expressão por extenso, quando ela tem um jeito conhecido (senão, a própria). */
  readonly schedule: (cron: string) => string;
}

/** Os jeitos conhecidos de uma expressão: a hora (`9:00`) e os dias. */
function shapeOf(cron: string): { readonly time: string; readonly days: string } | 'hourly' | null {
  if (cron === '0 * * * *') return 'hourly';
  const timed = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(cron);
  if (!timed) return null;
  const [, minute = '0', hour = '0', days = '*'] = timed;
  return { time: `${hour}:${minute.padStart(2, '0')}`, days };
}

function schedule(
  cron: string,
  hourly: string,
  weekdays: readonly string[],
  phrases: {
    readonly daily: (time: string) => string;
    readonly weekdays: (time: string) => string;
    readonly weekly: (day: string, time: string) => string;
  },
): string {
  const shape = shapeOf(cron);
  if (shape === 'hourly') return hourly;
  if (shape === null) return cron;
  if (shape.days === '*') return phrases.daily(shape.time);
  if (shape.days === '1-5') return phrases.weekdays(shape.time);
  return phrases.weekly(weekdays[Number(shape.days)] ?? shape.days, shape.time);
}

const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const EN: Wording = {
  automations: 'Automations',
  automationsHint:
    'Triggers of each project: a schedule that calls an agent. They live in .verbo/triggers and are versioned with the project; each person turns on the ones that run on their machine. A time missed while the machine was off runs as soon as it is back.',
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
  running: 'Running',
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
  },
  time: 'Time (HH:MM)',
  cron: 'Cron expression (minute hour day month weekday)',
  timezone: 'Time zone',
  upcoming: 'Next times',
  save: 'Save',
  cancel: 'Cancel',
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  schedule: (cron) =>
    schedule(cron, 'Every hour', EN_DAYS, {
      daily: (time) => `Every day at ${time}`,
      weekdays: (time) => `Weekdays at ${time}`,
      weekly: (day, time) => `Every ${day} at ${time}`,
    }),
};

const PT_DAYS = [
  'Todo domingo',
  'Toda segunda',
  'Toda terça',
  'Toda quarta',
  'Toda quinta',
  'Toda sexta',
  'Todo sábado',
];

const PT: Wording = {
  automations: 'Automações',
  automationsHint:
    'Os gatilhos de cada projeto: um horário que chama um agente. Eles ficam em .verbo/triggers, versionados com o projeto; cada pessoa liga os que disparam na máquina dela. Um horário perdido com a máquina desligada roda assim que ela volta.',
  triggers: 'Gatilhos',
  triggersHint:
    'Um horário que chama este agente com as instruções dele, num chat novo e numa cópia de trabalho só dele. Fica em .verbo/triggers, com o projeto; dispara nesta máquina só enquanto estiver ligado para você.',
  noTriggers: 'Nenhum gatilho ainda.',
  noProjects: 'Abra um projeto para criar gatilhos.',
  newTrigger: 'Novo gatilho',
  editTrigger: (name) => `Editar ${name}`,
  removeTrigger: (name) => `Apagar ${name}`,
  fireNow: (name) => `Disparar ${name} agora`,
  armed: 'Ligado para você, nesta máquina',
  disarmed: 'Desligado para você',
  running: 'Rodando',
  next: (when) => `Próximo: ${when}`,
  noNext: 'Sem próximo horário',
  last: (when) => `Último: ${when}`,
  late: 'atrasado',
  manual: 'à mão',
  openRun: 'Abrir o chat',
  name: 'Nome',
  agent: 'Agente',
  modes: {
    hourly: 'De hora em hora',
    daily: 'Todo dia',
    weekdays: 'Dias úteis',
    weekly: 'Toda semana',
    custom: 'Cron',
  },
  time: 'Hora (HH:MM)',
  cron: 'Expressão cron (minuto hora dia mês dia-da-semana)',
  timezone: 'Fuso',
  upcoming: 'Próximos horários',
  save: 'Salvar',
  cancel: 'Cancelar',
  weekdays: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
  schedule: (cron) =>
    schedule(cron, 'De hora em hora', PT_DAYS, {
      daily: (time) => `Todo dia às ${time}`,
      weekdays: (time) => `Dias úteis às ${time}`,
      weekly: (day, time) => `${day} às ${time}`,
    }),
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos dos gatilhos, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
