import { useEffect } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { ContextFolder, Project } from '../../../../../shared/schemas/project.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
import type { Opened } from './use-opened.hook';
import type { Sandboxes } from './use-sandboxes.hook';

/** O aviso de que as pastas de um contexto mudaram (o mesmo que `useFolders` dá). */
const CHANGED = 'verbo-ade:context-folders';

/** A chave do recurso das pastas de um contexto (pela raiz). */
const PREFIX = 'projects/folders:';

type FoldersRead =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly folders: readonly ContextFolder[] }
  | { readonly status: 'failed'; readonly error: AppError };

/** As pastas ainda não lidas: como as que não chegaram, não se sabe o que têm. */
const LOADING: FoldersRead = { status: 'loading' };

/**
 * As pastas do contexto de uma raiz, lidas uma vez por quem as mostra primeiro. Sem o servidor, fica
 * o que já se tinha, ou o esboço: relidas quando a conexão volta.
 */
function resourceOf(key: string): Resource<FoldersRead> {
  return {
    load: async (current) => {
      const found = await window.verbo.projects.folders({ path: key.slice(PREFIX.length) });
      if (found.ok) return { status: 'ready', folders: found.value.folders };
      if (found.error.code === 'server-offline') return current ?? LOADING;
      return { status: 'failed', error: found.error };
    },
    watch: [],
  };
}

/** Um contexto: a chave (`''`, a Pessoal; um projeto, a raiz) e o projeto, se é um. */
interface ContextEntry {
  readonly key: string;
  readonly project: Project | undefined;
}

export interface Contexts {
  /** Os projetos ainda não chegaram (ou não vieram): não se sabe quais contextos existem. */
  readonly loading: boolean;
  /** A Pessoal, primeiro, e um contexto por projeto aberto que não é pasta de outro, na ordem. */
  readonly list: readonly ContextEntry[];
  /**
   * Os projetos abertos que não se descreveram agora (pelo caminho): nem contexto nem fechados, só
   * desconhecidos até a próxima leitura.
   */
  readonly failing: readonly string[];
  /**
   * De que contexto é um caminho: sem caminho, a Pessoal (`''`); a raiz, uma pasta do contexto, a
   * pasta de um sandbox de qualquer uma delas ou um projeto aberto que é pasta de outro, a raiz do
   * contexto; fora de todo contexto aberto, `null`; enquanto uma lista de que isso depende carrega
   * (ou se falhou), ou com um projeto que não se descreveu agora (o caminho pode ser dele), `undefined`.
   */
  readonly ownerOf: (path?: string) => string | null | undefined;
}

/** As pastas onde moram os chats de uma pasta do contexto: ela e a de cada sandbox dela. */
function shelfOf(folder: string, sandboxes: Sandboxes): readonly string[] {
  return [folder, ...sandboxes.of(folder).map((sandbox) => sandbox.path)];
}

/** As pastas lidas de uma raiz, nesta máquina (`undefined`, ainda não lidas ou que falharam). */
function hereOf(read: FoldersRead | undefined): readonly string[] | undefined {
  if (read?.status !== 'ready') return undefined;
  return read.folders.flatMap((folder) => (folder.path === null ? [] : [folder.path]));
}

/** A raiz do contexto que tem o caminho numa das pastas dele; `undefined` se alguma não foi lida. */
function ownerAmong(
  path: string,
  roots: readonly string[],
  sandboxes: Sandboxes,
  folders: ReadonlyMap<string, FoldersRead>,
): string | null | undefined {
  const owner = roots.find((root) => shelfOf(root, sandboxes).includes(path));
  if (owner !== undefined) return owner;
  const reads = roots.map((root) => ({ root, here: hereOf(folders.get(`${PREFIX}${root}`)) }));
  const found = reads.find(({ here }) =>
    here?.some((folder) => shelfOf(folder, sandboxes).includes(path)),
  );
  if (found) return found.root;
  return reads.some(({ here }) => here === undefined) ? undefined : null;
}

/**
 * Os contextos desta máquina (a Pessoal e os projetos abertos que não são pasta de outro) e de qual
 * deles é cada pasta: a raiz e as pastas do contexto encontradas aqui, cada uma com os sandboxes dela
 * (as mesmas que a barra lateral mostra). As pastas de cada contexto são relidas quando mudam.
 */
export function useContexts({
  opened,
  sandboxes,
}: {
  readonly opened: Opened;
  readonly sandboxes: Sandboxes;
}): Contexts {
  const projects = opened.state.status === 'ready' ? opened.state.projects : undefined;
  const failing = opened.state.status === 'ready' ? opened.state.invalid : [];
  const roots = (projects ?? []).flatMap((one) => (one.primary === undefined ? [one.path] : []));
  const { values: folders, reload } = useResources(
    roots.map((root) => `${PREFIX}${root}`),
    resourceOf,
  );
  const keys = roots.join('\n');
  useEffect(() => {
    const listen = (): void => {
      keys.split('\n').forEach((root) => void reload(`${PREFIX}${root}`));
    };
    window.addEventListener(CHANGED, listen);
    return () => window.removeEventListener(CHANGED, listen);
  }, [keys, reload]);
  return {
    loading: projects === undefined,
    list: [
      { key: '', project: undefined },
      ...(projects ?? [])
        .filter((one) => one.primary === undefined)
        .map((one) => ({ key: one.path, project: one })),
    ],
    failing,
    ownerOf: (path) => {
      if (path === undefined) return '';
      if (projects === undefined) return;
      if (roots.includes(path)) return path;
      const primary = projects.find((one) => one.path === path)?.primary;
      if (primary !== undefined) return primary;
      if (sandboxes.state.status !== 'ready') return;
      const owner = ownerAmong(path, roots, sandboxes, folders);
      return owner === null && failing.length > 0 ? undefined : owner;
    },
  };
}
