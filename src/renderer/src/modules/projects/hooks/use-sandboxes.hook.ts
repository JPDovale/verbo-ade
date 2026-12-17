import { useCallback } from 'react';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type SandboxesState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly sandboxes: readonly Sandbox[];
      readonly limits: Readonly<Record<string, number>>;
    }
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
  /** Abre uma porta (de um sandbox) no navegador do app. */
  readonly visit: (port: number) => void;
  /** Quantos sandboxes do projeto podem estar no ar ao mesmo tempo nesta máquina (`null`: sem limite). */
  readonly limitOf: (project: string) => number | null;
  /** Grava o limite do projeto (`null` tira); os que esperavam na fila sobem se couberem. */
  readonly setLimit: (project: string, limit: number | null) => Promise<AppError | undefined>;
}

/** A chave do recurso no store. */
const KEY = 'sandboxes/list';

const LOADING: SandboxesState = { status: 'loading' };

/**
 * Os sandboxes, relidos a cada `sandboxes:changed` (o estado muda enquanto a aplicação sobe). Sem o
 * servidor, fica o que já se tinha, ou o esboço: relidos quando a conexão volta.
 */
const RESOURCE: Resource<SandboxesState> = {
  load: async (current) => {
    const listed = await window.verbo.sandboxes.list({});
    if (listed.ok)
      return { status: 'ready', sandboxes: listed.value.sandboxes, limits: listed.value.limits };
    if (listed.error.code === 'server-offline') return current ?? LOADING;
    return { status: 'failed', error: listed.error };
  },
  watch: [{ channel: sandboxesEvents.changed.channel }],
};

/**
 * Os sandboxes desta máquina, divididos por quem os mostra e relidos quando o servidor avisa que um
 * mudou: criar, subir, parar e apagar (cada um relê a lista na hora), e o limite de cada projeto de
 * quantos ficam no ar juntos.
 */
export function useSandboxes(): Sandboxes {
  const { values, reload: again } = useResources([KEY], () => RESOURCE);
  const state = values.get(KEY) ?? LOADING;
  const reload = useCallback(() => again(KEY), [again]);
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
    visit: (port) => void window.verbo.browser.open({ url: `http://localhost:${String(port)}` }),
    limitOf: (project) => (state.status === 'ready' ? (state.limits[project] ?? null) : null),
    setLimit: (project, limit) => act(() => window.verbo.sandboxes.limit({ project, limit })),
  };
}
