import { useCallback, useEffect, useState } from 'react';
import type { testsContract } from '../../../../../shared/contracts/tests.contract';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';

/** O quadro dos testes de um projeto: as vagas, as baterias e as execuções. */
type Board = OutputOf<typeof testsContract.list>;

/** De quanto em quanto tempo a fila é relida (as execuções andam sozinhas). */
const POLL_MS = 1500;

/** Quantas execuções vêm de cada vez (as outras, pedindo mais). */
const PAGE = 50;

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

/** O mesmo estado (as mesmas execuções, do mesmo jeito). */
function same(one: TestsState, other: TestsState): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** A fila de testes de um projeto (a raiz dele), relida a cada `poll` milissegundos. */
export function useTests(project: string, poll = POLL_MS): Tests {
  const [state, setState] = useState<TestsState>({ status: 'loading' });
  const [limit, setLimit] = useState(PAGE);
  const reload = useCallback(
    () =>
      window.verbo.tests.list({ project, limit }).then((listed) => {
        const next: TestsState = listed.ok
          ? { status: 'ready', board: listed.value }
          : { status: 'failed', error: listed.error };
        setState((current) => (same(current, next) ? current : next));
      }),
    [project, limit],
  );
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
