import type { MachineJob } from '../../../../../shared/schemas/remote.schema';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording as Catalog } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da moldura do app, com o instante e a memória ainda por escrever. */
export interface Wording extends Omit<Catalog, 'resets' | 'gigabytes'> {
  /** Quando a janela recomeça (um instante ISO 8601): o dia da semana e a hora, no fuso de quem usa. */
  readonly resets: (at: string) => string;
  /** A memória usada e a total (em bytes), em GB com uma casa. */
  readonly gigabytes: (used: number, total: number) => string;
  /**
   * O uso de um limite por extenso: quantos em uso, de quantos; sem contagem, só o limite; sem o
   * limite lido, que ele é desconhecido.
   */
  readonly limitUsage: (limit: MachineJob) => string;
}

/** O uso de um limite por extenso, com os textos do catálogo. */
function usageOf(catalog: Catalog, { limit, occupancy }: MachineJob): string {
  if (limit === undefined)
    return occupancy === null ? catalog.limitUnknown : catalog.inUseLimitUnknown(occupancy.running);
  if (occupancy === null) return limit === null ? catalog.unlimited : catalog.limitOnly(limit);
  if (limit === null) return catalog.inUseUnlimited(occupancy.running);
  return catalog.inUseOf(occupancy.running, limit);
}

const CATALOGS: Readonly<Record<Language, Catalog>> = { en: enCatalog, pt: ptCatalog };

/** Os textos da moldura do app, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  const catalog = CATALOGS[useText().locale];
  const formats = useFormats();
  return {
    ...catalog,
    resets: (at) => catalog.resets(formats.moment(Date.parse(at))),
    gigabytes: (used, total) =>
      catalog.gigabytes(formats.gigabytes(used), formats.gigabytes(total)),
    limitUsage: (limit) => usageOf(catalog, limit),
  };
}
