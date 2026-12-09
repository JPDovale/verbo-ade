import notes from '../../../../../../CHANGELOG.md?raw';
import { changelog, type Release } from '../../../../../shared/kernel/changelog';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

export interface Changelog {
  /** As versões do `CHANGELOG.md` que veio com o app, a mais nova em cima. */
  readonly releases: readonly Release[];
  /** A versão que está rodando; `null` até a leitura chegar (ou quando ela falha). */
  readonly current: string | null;
}

/** A chave do recurso no store. */
const KEY = 'updates/current';

/** A versão que está rodando, lida do estado da atualização; uma leitura que falha deixa a de antes. */
const RESOURCE: Resource<string | null> = {
  load: (current) =>
    window.verbo.updates
      .state({})
      .then((result) => (result.ok ? result.value.current : (current ?? null))),
  watch: [],
};

/** O changelog vem no pacote do app: é o desta versão, lido uma vez. */
const RELEASES = changelog(notes);

/**
 * As novidades do app: o que mudou em cada versão (o `CHANGELOG.md` do repositório, que vai junto no
 * pacote) e qual delas está rodando.
 */
export function useChangelog(): Changelog {
  const current = useResources([KEY], () => RESOURCE).values.get(KEY) ?? null;
  return { releases: RELEASES, current };
}
