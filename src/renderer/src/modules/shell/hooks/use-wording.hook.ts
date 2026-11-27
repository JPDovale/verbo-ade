import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da moldura do app (o uso das contas, na barra de título). */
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
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos da moldura do app, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
