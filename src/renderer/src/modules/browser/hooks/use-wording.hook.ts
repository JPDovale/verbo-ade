import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useText } from '../../language/hooks/use-text.hook';

export type { Wording } from '../catalogs/en.catalog';

const CATALOGS: Readonly<Record<Language, Wording>> = { en: enCatalog, pt: ptCatalog };

/** Os textos do navegador embutido, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  const catalog = CATALOGS[useText().locale];
  return { ...catalog, usedBy: (chat) => catalog.usedBy(chat === '' ? catalog.anAgent : chat) };
}
