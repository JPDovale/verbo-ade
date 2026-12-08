import { useCallback, useState } from 'react';
import { testsEvents, type testsContract } from '../../../../../shared/contracts/tests.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** O quadro dos testes de um projeto: as vagas, as baterias e as execuções. */
type Board = OutputOf<typeof testsContract.list>;

/** Quantas execuções vêm de cada vez (as outras, pedindo mais). */
const PAGE = 50;

/** O máximo que o contrato aceita: as execuções de uma conversa vêm todas. */
const ALL = 10_000;

type TestsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly board: Board }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Tests {
  readonly state: TestsState;
  /** Pede as baterias (sem nenhuma, todas) do código da pasta como está agora: o erro, se não deu. */
  readonly run: (source: string, suites: readonly string[]) => Promise<AppError | undefined>;
  readonly cancel: (id: string) => Promise<AppError | undefined>;
  /** Traz mais execuções antigas (todas ficam gravadas). */
  readonly more: () => void;
}

/** O pedido: as primeiras `limit` do projeto ou, de alguém, todas as dele. */
function queryOf(
  limit: number,
  {
    chats,
    sources,
    branches,
    since,
  }: Record<'chats' | 'sources' | 'branches' | 'since', string | undefined>,
) {
  if (chats === undefined || sources === undefined || branches === undefined) return { limit };
  return {
    limit: ALL,
    chats: lines(chats),
    sources: lines(sources),
    branches: lines(branches),
    ...(since === undefined ? {} : { since }),
  };
}

function lines(text: string): string[] {
  return text.split('\n').filter(Boolean);
}

/** De quem se quer as execuções (sem dizer, todas as do projeto). */
export interface Own {
  readonly chats: readonly string[];
  readonly sources: readonly string[];
  readonly branches: readonly string[];
  /** Desde quando (o começo da conversa): pastas e branches só casam com execuções a partir daí. */
  readonly since?: string | undefined;
}

/** O quadro de um pedido, relido a cada `tests:changed` do projeto. */
function resourceOf(project: string, query: ReturnType<typeof queryOf>): Resource<TestsState> {
  return {
    load: () =>
      window.verbo.tests
        .list({ project, ...query })
        .then((listed) =>
          listed.ok
            ? { status: 'ready', board: listed.value }
            : { status: 'failed', error: listed.error },
        ),
    watch: [{ channel: testsEvents.changed.channel, when: (data) => data.project === project }],
  };
}

/**
 * A fila de testes de um projeto (a raiz dele), dividida por quem mostra o mesmo pedido e relida
 * quando o servidor avisa que uma execução do projeto mudou. Com `own`, só as execuções daqueles
 * chats, pastas e branches, todas.
 */
export function useTests(project: string, own?: Own): Tests {
  const [limit, setLimit] = useState(PAGE);
  const query = queryOf(limit, {
    chats: own?.chats.join('\n'),
    sources: own?.sources.join('\n'),
    branches: own?.branches.join('\n'),
    since: own?.since,
  });
  // O pedido inteiro na chave: quem pede o mesmo divide a leitura; outro pedido é outra leitura.
  const key = `tests/list/${project}/${JSON.stringify(query)}`;
  const { values, reload: again } = useResources([key], () => resourceOf(project, query));
  const state = values.get(key) ?? { status: 'loading' };
  const reload = useCallback(() => again(key), [again, key]);
  // Estável: quem pede mais num efeito (a janela de uma execução antiga) não pede de novo a cada render.
  const more = useCallback(() => setLimit((current) => current + PAGE), []);
  return {
    state,
    run: async (source, suites) => {
      const asked = await window.verbo.tests.run({ source, suites: [...suites] });
      await reload();
      return asked.ok ? undefined : asked.error;
    },
    cancel: async (id) => {
      const cancelled = await window.verbo.tests.cancel({ id });
      await reload();
      return cancelled.ok ? undefined : cancelled.error;
    },
    more,
  };
}
