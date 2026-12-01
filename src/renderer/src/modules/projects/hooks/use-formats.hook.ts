import { useText } from '../../language/hooks/use-text.hook';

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
}

/** Os formatos das métricas no idioma do app: números, durações e datas. */
export function useFormats(): Formats {
  const { locale } = useText();
  const number = new Intl.NumberFormat(locale);
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
  const day = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' });
  const month = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' });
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
  };
}
