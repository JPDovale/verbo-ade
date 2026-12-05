import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording as Catalog } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos dos gatilhos, com o estado comum de rodando e o horário por extenso. */
export interface Wording extends Omit<Catalog, 'days' | 'daily' | 'weekdaysAt' | 'weekly'> {
  readonly running: string;
  /** O horário de uma expressão por extenso, quando ela tem um jeito conhecido (senão, a própria). */
  readonly schedule: (cron: string) => string;
}

const CATALOGS: Readonly<Record<Language, Catalog>> = { en: enCatalog, pt: ptCatalog };

/** Os jeitos conhecidos de uma expressão: a hora (`9:00`) e os dias. */
function shapeOf(cron: string): { readonly time: string; readonly days: string } | 'hourly' | null {
  if (cron === '0 * * * *') return 'hourly';
  const timed = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(cron);
  if (!timed) return null;
  const [, minute = '0', hour = '0', days = '*'] = timed;
  return { time: `${hour}:${minute.padStart(2, '0')}`, days };
}

/** A expressão por extenso, com as frases do catálogo. */
function schedule(cron: string, catalog: Catalog): string {
  const shape = shapeOf(cron);
  if (shape === 'hourly') return catalog.modes.hourly;
  if (shape === null) return cron;
  if (shape.days === '*') return catalog.daily(shape.time);
  if (shape.days === '1-5') return catalog.weekdaysAt(shape.time);
  return catalog.weekly(catalog.days[Number(shape.days)] ?? shape.days, shape.time);
}

/** Os textos dos gatilhos, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  const text = useText();
  const { capital } = useFormats();
  const catalog = CATALOGS[text.locale];
  return {
    ...catalog,
    running: capital(text.states.running),
    schedule: (cron) => schedule(cron, catalog),
  };
}
