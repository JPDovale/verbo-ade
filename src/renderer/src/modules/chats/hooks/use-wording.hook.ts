import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording as Catalog } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da seção Chats, com os números ainda por escrever. */
export interface Wording extends Omit<
  Catalog,
  | 'evalsRound'
  | 'evalUnfinished'
  | 'evalExit'
  | 'specVersion'
  | 'specTitle'
  | 'specVersionTab'
  | 'context'
  | 'contextOf'
  | 'runningTools'
  | 'approvedOf'
  | 'imagePosition'
> {
  /** A marca de uma rodada dos evals do agente, e como cada um terminou. */
  readonly evalsRound: (round: number, of: number) => string;
  readonly evalFailed: (code: number | null) => string;
  readonly specVersion: (version: number, when: string) => string;
  readonly specTitle: (version: number) => string;
  readonly specVersionTab: (version: number) => string;
  /** O contexto em uso, em tokens, e a janela, quando se sabe. */
  readonly context: (used: number, limit: number | undefined) => string;
  readonly runningTools: (count: number) => string;
  /** Como a pessoa respondeu um pedido de aprovação, no histórico (quantos itens de quantos). */
  readonly approvedOf: (approved: number, asked: number) => string;
  readonly imagePosition: (position: number, total: number) => string;
}

const CATALOGS: Readonly<Record<Language, Catalog>> = { en: enCatalog, pt: ptCatalog };

/** Os textos da seção Chats, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  const catalog = CATALOGS[useText().locale];
  const { tokens } = useFormats();
  return {
    ...catalog,
    evalsRound: (round, of) => catalog.evalsRound(String(round), String(of)),
    evalFailed: (code) => (code === null ? catalog.evalUnfinished : catalog.evalExit(String(code))),
    specVersion: (version, when) => catalog.specVersion(String(version), when),
    specTitle: (version) => catalog.specTitle(String(version)),
    specVersionTab: (version) => catalog.specVersionTab(String(version)),
    context: (used, limit) =>
      limit === undefined
        ? catalog.context(tokens(used))
        : catalog.contextOf(tokens(used), tokens(limit), String(Math.round((used / limit) * 100))),
    runningTools: (count) => catalog.runningTools(String(count)),
    approvedOf: (approved, asked) =>
      approved === 0 ? catalog.decisions.deny : catalog.approvedOf(String(approved), String(asked)),
    imagePosition: (position, total) => catalog.imagePosition(String(position), String(total)),
  };
}
