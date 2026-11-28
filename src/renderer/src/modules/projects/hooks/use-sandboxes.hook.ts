import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';

/** De quanto em quanto tempo os sandboxes são relidos (o estado muda enquanto a aplicação sobe). */
const POLL_MS = 1500;

type SandboxesState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly sandboxes: readonly Sandbox[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Sandboxes {
  readonly state: SandboxesState;
  /** Os sandboxes de um projeto (a raiz dele). */
  readonly of: (project: string) => readonly Sandbox[];
  /** O sandbox de um id, se existe. */
  readonly find: (id: string) => Sandbox | undefined;
  /** Sobe a aplicação na pasta dada (a raiz do projeto, uma worktree), no sandbox dela. */
  readonly create: (folder: string) => Promise<{ sandbox?: Sandbox; error?: AppError }>;
  readonly start: (id: string) => Promise<AppError | undefined>;
  readonly stop: (id: string) => Promise<AppError | undefined>;
  readonly remove: (id: string) => Promise<AppError | undefined>;
}

/** O mesmo estado (os mesmos sandboxes, do mesmo jeito). */
function same(one: SandboxesState, other: SandboxesState): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/**
 * Os sandboxes desta máquina, relidos a cada `poll` milissegundos: criar, subir, parar e apagar
 * (cada um relê a lista na hora).
 */
export function useSandboxes(poll = POLL_MS): Sandboxes {
  const [state, setState] = useState<SandboxesState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.sandboxes.list({}).then((listed) => {
        const next: SandboxesState = listed.ok
          ? { status: 'ready', sandboxes: listed.value.sandboxes }
          : { status: 'failed', error: listed.error };
        setState((current) => (same(current, next) ? current : next));
      }),
    [],
  );
  useEffect(() => {
    void reload();
    const timer = setInterval(() => void reload(), poll);
    return () => clearInterval(timer);
  }, [reload, poll]);
  const all = state.status === 'ready' ? state.sandboxes : [];
  const act = async (
    run: () => Promise<{ ok: true } | { ok: false; error: AppError }>,
  ): Promise<AppError | undefined> => {
    const done = await run();
    await reload();
    return done.ok ? undefined : done.error;
  };
  return {
    state,
    of: (project) => all.filter((sandbox) => sandbox.project === project),
    find: (id) => all.find((sandbox) => sandbox.id === id),
    create: async (folder) => {
      const created = await window.verbo.sandboxes.create({ folder });
      await reload();
      return created.ok ? { sandbox: created.value } : { error: created.error };
    },
    start: (id) => act(() => window.verbo.sandboxes.start({ id })),
    stop: (id) => act(() => window.verbo.sandboxes.stop({ id })),
    remove: (id) => act(() => window.verbo.sandboxes.remove({ id })),
  };
}
