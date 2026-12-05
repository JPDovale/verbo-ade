import type { CommandLane } from '../../../../../shared/schemas/command.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording as Catalog } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da fila de comandos, com a linha que conta a fila. */
export interface Wording extends Omit<Catalog, 'line'> {
  /** Quantos rodam e quantos esperam, numa frase curta. */
  readonly line: (lane: CommandLane) => string;
}

const CATALOGS: Readonly<Record<Language, Catalog>> = { en: enCatalog, pt: ptCatalog };

/** Os textos da fila de comandos, no idioma da interface. */
export function useWording(): Wording {
  const catalog = CATALOGS[useText().locale];
  const { number } = useFormats();
  return {
    ...catalog,
    line: ({ running, waiting }) => catalog.line(number(running.length), number(waiting.length)),
  };
}
