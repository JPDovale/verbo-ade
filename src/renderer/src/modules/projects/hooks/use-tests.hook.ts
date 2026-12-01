import { useCallback, useEffect, useRef, useState } from 'react';
import type { testsContract } from '../../../../../shared/contracts/tests.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';

/** O quadro dos testes de um projeto: as vagas, as baterias e as execuções. */
type Board = OutputOf<typeof testsContract.list>;

/** De quanto em quanto tempo a fila é relida (as execuções andam sozinhas). */
const POLL_MS = 1500;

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

/** O mesmo estado (as mesmas execuções, do mesmo jeito). */
function same(one: TestsState, other: TestsState): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** De quem se quer as execuções (sem dizer, todas as do projeto). */
export interface Own {
  readonly chats: readonly string[];
  readonly sources: readonly string[];
  readonly branches: readonly string[];
  /** Desde quando (o começo da conversa): pastas e branches só casam com execuções a partir daí. */
  readonly since?: string | undefined;
}

/**
 * A fila de testes de um projeto (a raiz dele), relida a cada `poll` milissegundos. Com `own`, só as
 * execuções daqueles chats, pastas e branches, todas.
 */
export function useTests(project: string, poll = POLL_MS, own?: Own): Tests {
  const [state, setState] = useState<TestsState>({ status: 'loading' });
  const [limit, setLimit] = useState(PAGE);
  // Em texto, para a releitura só recomeçar quando os chats ou as pastas mudam de verdade.
  const chats = own?.chats.join('\n');
  const sources = own?.sources.join('\n');
  const branches = own?.branches.join('\n');
  const since = own?.since;
  // Só a resposta do último pedido vale: uma atrasada, de quando a conversa era outra, não volta.
  const latest = useRef(0);
  const reload = useCallback(() => {
    latest.current += 1;
    const ticket = latest.current;
    return window.verbo.tests
      .list({ project, ...queryOf(limit, { chats, sources, branches, since }) })
      .then((listed) => {
        if (ticket !== latest.current) return;
        const next: TestsState = listed.ok
          ? { status: 'ready', board: listed.value }
          : { status: 'failed', error: listed.error };
        setState((current) => (same(current, next) ? current : next));
      });
  }, [project, limit, chats, sources, branches, since]);
  useEffect(() => {
    void reload();
    const timer = setInterval(() => void reload(), poll);
    return () => clearInterval(timer);
  }, [reload, poll]);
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
    more: () => setLimit((current) => current + PAGE),
  };
}
