import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useText } from '../../language/hooks/use-text.hook';

export type { Wording } from '../catalogs/en.catalog';

const CATALOGS: Readonly<Record<Language, Wording>> = { en: enCatalog, pt: ptCatalog };

/** Os textos das máquinas (a página e o fluxo de ligar uma), no idioma da interface. */
export function useWording(): Wording {
  return CATALOGS[useText().locale];
}
