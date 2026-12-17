import { useEffect } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type { ContextFolder } from '../../../../../shared/schemas/project.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
import { useMoved } from './use-moved.hook';
import { usePicker } from './use-picker.hook';

/** O aviso de que as pastas de um contexto mudaram: quem as lê em outro lugar relê. */
const CHANGED = 'verbo-ade:context-folders';

type FoldersState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly folders: readonly ContextFolder[];
      /** O principal do contexto de que este repositório é uma pasta; `null` quando não é. */
      readonly primary: ContextFolder | null;
    }
  | { readonly status: 'failed'; readonly error: AppError };

/** Uma pasta do contexto encontrada nesta máquina. */
export interface Located {
  readonly name: string;
  readonly path: string;
}

export interface Folders {
  readonly state: FoldersState;
  /** As pastas do contexto que se sabe onde estão nesta máquina: o nome e o lugar de cada uma. */
  readonly here: readonly Located[];
  /**
   * Pede uma pasta (com o título dado; no diálogo do sistema ou, numa máquina remota, no seletor do
   * app) e junta o repositório dela ao contexto ou, se ele já está no contexto, diz que o clone dele
   * aqui é este: o erro, se não deu.
   */
  readonly attach: (title: string) => Promise<AppError | undefined>;
  /** Tira do contexto o repositório desse `origin`: o erro, se não deu. */
  readonly detach: (remote: string) => Promise<AppError | undefined>;
  /**
   * Faz da pasta (um clone de uma das pastas do contexto) o repositório principal, que passa a ser o
   * projeto aberto aqui: o erro, se não deu.
   */
  readonly promote: (folder: string) => Promise<AppError | undefined>;
  /** Abre o principal do contexto de que este repositório é uma pasta, e vai para ele. */
  readonly openPrimary: () => Promise<AppError | undefined>;
}

const NONE: FoldersState = { status: 'ready', folders: [], primary: null };

const LOADING: FoldersState = { status: 'loading' };

/**
 * A chave do recurso das pastas de um projeto no store (pela raiz). Não é a de `useContexts`
 * (`projects/folders:`), que guarda outro valor (sem o principal).
 */
const PREFIX = 'projects/folders/';

/**
 * As pastas do contexto de um projeto (pela chave). Sem o servidor (ainda subindo, ou voltando de um
 * reinício), fica o que já se tinha, ou o esboço: elas são relidas quando a conexão volta.
 */
function resourceOf(key: string): Resource<FoldersState> {
  return {
    load: async (current) => {
      const found = await window.verbo.projects.folders({ path: key.slice(PREFIX.length) });
      if (found.ok) return { status: 'ready', ...found.value };
      if (found.error.code === 'server-offline') return current ?? LOADING;
      return { status: 'failed', error: found.error };
    },
    watch: [],
  };
}

/** Avisa quem lê as pastas que elas mudaram, quando deu: o erro, se não deu. */
function settled<T>(result: Result<T, AppError>): AppError | undefined {
  if (!result.ok) return result.error;
  window.dispatchEvent(new Event(CHANGED));
  return;
}

/**
 * As outras pastas do contexto de um projeto (as do `verbo.yaml` dele) e onde cada uma está nesta
 * máquina; sem projeto (a pasta pessoal), nenhuma. Juntar ou tirar uma avisa os outros lugares que
 * as leem (a barra lateral, as configurações do projeto); a conexão com o servidor voltando também
 * as relê.
 */
export function useFolders(project?: string): Folders {
  const key = project === undefined ? undefined : `${PREFIX}${project}`;
  const { values, reload } = useResources(key === undefined ? [] : [key], resourceOf);
  const moved = useMoved();
  const picker = usePicker();
  const state = key === undefined ? NONE : (values.get(key) ?? LOADING);
  useEffect(() => {
    if (key === undefined) return;
    const listen = (): void => void reload(key);
    window.addEventListener(CHANGED, listen);
    return () => window.removeEventListener(CHANGED, listen);
  }, [key, reload]);
  return {
    state,
    here:
      state.status === 'ready'
        ? state.folders.flatMap(({ name, path }) => (path === null ? [] : [{ name, path }]))
        : [],
    attach: async (title) => {
      if (project === undefined) return;
      const chosen = await picker.pick(title);
      if (!chosen.ok) return chosen.error;
      if (chosen.value.path === null) return;
      return settled(
        await window.verbo.projects.attach({ path: project, folder: chosen.value.path }),
      );
    },
    detach: async (remote) => {
      if (project === undefined) return;
      return settled(await window.verbo.projects.detach({ path: project, remote }));
    },
    promote: async (folder) => {
      if (project === undefined) return;
      const promoted = await window.verbo.projects.promote({ path: project, folder });
      if (!promoted.ok) return settled(promoted);
      // O estado desta máquina dos gatilhos sai das duas pastas: os que saíram da antiga não deixam
      // flag órfão, e um flag de uma vida anterior da nova raiz não religa os que chegaram. Uma falha
      // aqui não desfaz a troca (sem o arquivo da pessoa, as entradas que sobram não disparam).
      await window.verbo.triggers.forget({ project });
      await window.verbo.triggers.forget({ project: promoted.value.path });
      moved(project, promoted.value.path);
      return settled(promoted);
    },
    openPrimary: async () => {
      const path = state.status === 'ready' ? state.primary?.path : undefined;
      if (project === undefined || path === undefined || path === null) return;
      const added = await window.verbo.projects.add({ path });
      if (added.ok) moved(project, added.value.path);
      return added.ok ? undefined : added.error;
    },
  };
}
