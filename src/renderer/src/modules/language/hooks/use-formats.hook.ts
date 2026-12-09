import { useText } from './use-text.hook';

export interface Formats {
  /** Um número inteiro, com o separador do idioma (1.284). */
  readonly number: (value: number) => string;
  /** Um número com até uma casa decimal (1,5). */
  readonly decimal: (value: number) => string;
  /** Um número grande, abreviado (12,9 mil). */
  readonly compact: (value: number) => string;
  /** Uma fração como porcentagem (50%). */
  readonly percent: (value: number) => string;
  /** Uma duração em milissegundos (`1 min 30 s`); sem valor, um traço. */
  readonly duration: (ms: number | null | undefined) => string;
  /** Uma data com a hora (29/11/2026 14:00). */
  readonly date: (ms: number) => string;
  /** Só o dia, curto (29/11). */
  readonly day: (ms: number) => string;
  /** O mês e o ano, curtos (dez. de 2025). */
  readonly month: (ms: number) => string;
  /** O dia, o mês e o ano, sem a hora (9 de dez. de 2026). */
  readonly calendar: (ms: number) => string;
  /** O dia da semana e a hora, curtos (sex., 14:00). */
  readonly moment: (ms: number) => string;
  /** Quanto algo levou, em segundos, curto: `41s`, `2min 5s`, `1h 5min` (abaixo de um segundo, `<1s`). */
  readonly elapsed: (seconds: number) => string;
  /** Uma contagem de tokens curta: 950, 12.4k, 1.2M (com o ponto, nos dois idiomas). */
  readonly tokens: (count: number) => string;
  /** Bytes em GB, sempre com uma casa e sem a unidade (6,5). */
  readonly gigabytes: (bytes: number) => string;
  /** Bytes de um jeito curto: em GB a partir de 1 GB (uma casa), senão em MB (512 MB). */
  readonly memory: (bytes: number) => string;
  /** Uma porcentagem já em pontos (a CPU da máquina): uma casa abaixo de 10%, senão sem casas. */
  readonly share: (percent: number) => string;
  /** O texto com a primeira letra maiúscula (rodando → Rodando), para um estado que vira título. */
  readonly capital: (text: string) => string;
}

/** Quanto algo levou: segundos até um minuto, depois minutos, depois horas. */
function elapsed(seconds: number): string {
  if (seconds > 0 && seconds < 1) return '<1s';
  const whole = Math.round(seconds);
  if (whole < 60) return `${String(whole)}s`;
  if (whole < 3600) {
    const rest = whole % 60;
    return `${String(Math.floor(whole / 60))}min${rest === 0 ? '' : ` ${String(rest)}s`}`;
  }
  const minutes = Math.floor((whole % 3600) / 60);
  return `${String(Math.floor(whole / 3600))}h${minutes === 0 ? '' : ` ${String(minutes)}min`}`;
}

/** Uma contagem de tokens curta, com o ponto (o jeito de escrever tokens nos dois idiomas). */
function tokens(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${String(Math.round(count / 100) / 10)}k`;
  return `${String(Math.round(count / 100_000) / 10)}M`;
}

/** Os formatos do app no idioma dele: números, durações, datas e tamanhos (o único lugar com Intl). */
export function useFormats(): Formats {
  const { locale } = useText();
  const number = new Intl.NumberFormat(locale);
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  const day = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' });
  const month = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' });
  const calendar = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const moment = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const fixed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const gigabytes = (bytes: number): string => fixed.format(bytes / 1024 ** 3);
  return {
    number: (value) => number.format(value),
    decimal: (value) => decimal.format(value),
    compact: (value) => compact.format(value),
    percent: (value) => percent.format(value),
    duration: (ms) => {
      if (ms === null || ms === undefined) return '–';
      const seconds = Math.round(ms / 1000);
      if (seconds < 60) return `${number.format(seconds)} s`;
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return `${number.format(minutes)} min ${number.format(seconds % 60)} s`;
      return `${number.format(Math.floor(minutes / 60))} h ${number.format(minutes % 60)} min`;
    },
    date: (ms) => date.format(ms),
    day: (ms) => day.format(ms),
    month: (ms) => month.format(ms),
    calendar: (ms) => calendar.format(ms),
    moment: (ms) => moment.format(ms),
    elapsed,
    tokens,
    gigabytes,
    memory: (bytes) =>
      bytes >= 1024 ** 3
        ? `${gigabytes(bytes)} GB`
        : `${number.format(Math.round(bytes / 1024 ** 2))} MB`,
    share: (points) => `${(points < 10 ? fixed : whole).format(points)}%`,
    capital: (text) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1),
  };
}
