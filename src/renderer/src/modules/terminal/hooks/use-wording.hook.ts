import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording as Catalog } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos do terminal integrado, com os números dos terminais e o código de saída do shell. */
export interface Wording extends Omit<Catalog, 'shell' | 'closeShell' | 'ended' | 'endedWith'> {
  readonly shell: (number: number) => string;
  readonly closeShell: (number: number) => string;
  readonly ended: (code: number | null) => string;
}

const CATALOGS: Readonly<Record<Language, Catalog>> = { en: enCatalog, pt: ptCatalog };

/** Os textos do terminal, no idioma da interface. */
export function useWording(): Wording {
  const catalog = CATALOGS[useText().locale];
  return {
    ...catalog,
    shell: (number) => catalog.shell(String(number)),
    closeShell: (number) => catalog.closeShell(String(number)),
    ended: (code) => (code === null ? catalog.ended : catalog.endedWith(String(code))),
  };
}
