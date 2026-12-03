import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da moldura do app (o uso das contas e da máquina e a atualização, na barra de título). */
export interface Wording {
  /** O nome do botão de uso de uma conta. */
  readonly usageOf: (label: string) => string;
  readonly plan: (plan: string) => string;
  readonly quotaWindows: Readonly<
    Record<'session' | 'weekly' | 'opus' | 'sonnet' | 'other', string>
  >;
  /** Quando a janela recomeça (o dia da semana e a hora, no fuso de quem usa). */
  readonly resets: (at: string) => string;
  readonly usageUnknown: string;
  /** O botão da versão nova já baixada: clicar reinicia o app e a instala. */
  readonly updateReady: (version: string) => string;
  /** O botão do uso da máquina (a CPU e a memória) e o título dos detalhes. */
  readonly machine: string;
  readonly cpu: string;
  /** A memória na barra (curta) e nos detalhes. */
  readonly ram: string;
  readonly memory: string;
  readonly cores: (count: number) => string;
  /** A memória usada e a total, em GB com uma casa. */
  readonly gigabytes: (used: number, total: number) => string;
}

/** Um instante (ISO 8601) curto, no idioma: o dia da semana e a hora. */
function moment(locale: string, at: string): string {
  const format = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return format.format(new Date(at));
}

/** A memória usada e a total em GB, com uma casa, no idioma. */
function gigabytesOf(locale: string, used: number, total: number): string {
  const format = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${format.format(used / 1024 ** 3)}/${format.format(total / 1024 ** 3)} GB`;
}

const EN: Wording = {
  usageOf: (label) => `Usage of ${label}`,
  plan: (plan) => `${plan} plan`,
  quotaWindows: {
    session: '5 hours',
    weekly: 'Week',
    opus: 'Opus (week)',
    sonnet: 'Sonnet (week)',
    other: 'Other',
  },
  resets: (at) => `Resets ${moment('en-US', at)}`,
  usageUnknown: 'Could not read the usage now.',
  updateReady: (version) => `Version ${version} is ready: restart to update`,
  machine: 'Machine usage',
  cpu: 'CPU',
  ram: 'RAM',
  memory: 'Memory',
  cores: (count) => (count === 1 ? '1 core' : `${String(count)} cores`),
  gigabytes: (used, total) => gigabytesOf('en-US', used, total),
};

const PT: Wording = {
  usageOf: (label) => `Uso de ${label}`,
  plan: (plan) => `Plano ${plan}`,
  quotaWindows: {
    session: '5 horas',
    weekly: 'Semana',
    opus: 'Opus (semana)',
    sonnet: 'Sonnet (semana)',
    other: 'Outra',
  },
  resets: (at) => `Recomeça ${moment('pt-BR', at)}`,
  usageUnknown: 'Não deu para ler o uso agora.',
  updateReady: (version) => `A versão ${version} está pronta: reiniciar para atualizar`,
  machine: 'Uso da máquina',
  cpu: 'CPU',
  ram: 'RAM',
  memory: 'Memória',
  cores: (count) => (count === 1 ? '1 núcleo' : `${String(count)} núcleos`),
  gigabytes: (used, total) => gigabytesOf('pt-BR', used, total),
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos da moldura do app, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
