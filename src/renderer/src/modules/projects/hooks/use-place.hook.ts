import { useCallback, useEffect, useState } from 'react';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { type Located, useFolders } from './use-folders.hook';
import { type Moved, useMoved } from './use-moved.hook';
import { useOpened, type Opened } from './use-opened.hook';
import { useSandboxes, type Sandboxes } from './use-sandboxes.hook';
import { useWording } from './use-wording.hook';

/** Onde o projeto escolhido fica guardado neste aparelho (a raiz dele; vazio, a pasta pessoal). */
const KEY = 'verbo-ade.place';

/** Uma das outras pastas do contexto, como a barra a desenha: o nome, o lugar e os sandboxes. */
interface PlaceFolder extends Located {
  readonly sandboxes: readonly Sandbox[];
}

/** O lugar escolhido como a barra o desenha: a pasta pessoal ou o projeto. */
export interface PlaceGroup {
  /** A raiz do projeto; sem ela, a pasta pessoal (`~/.verbo-ade`). */
  readonly root: string | undefined;
  readonly sandboxes: readonly Sandbox[];
  /**
   * As outras pastas do contexto do projeto encontradas nesta máquina, cada uma com os sandboxes
   * dela (nenhuma na pasta pessoal).
   */
  readonly folders: readonly PlaceFolder[];
  /** O nome do lugar (o do projeto ou o da pasta pessoal) e o detalhe dele. */
  readonly header: { readonly title: string; readonly detail?: string | undefined };
}

export interface Place {
  /** Os projetos abertos nesta máquina. */
  readonly opened: Opened;
  readonly sandboxes: Sandboxes;
  /** Os projetos ainda não chegaram: não se sabe qual está escolhido. */
  readonly loading: boolean;
  /** O projeto escolhido; sem ele, a pasta pessoal. */
  readonly current: Project | undefined;
  /**
   * A chave do contexto escolhido: `''`, a Pessoal; um projeto, a raiz. Enquanto os projetos não
   * chegam, a guardada neste aparelho.
   */
  readonly key: string;
  /** O lugar escolhido: a raiz, os sandboxes e o nome. */
  readonly group: PlaceGroup;
  /** Escolhe um projeto (a raiz dele); sem raiz, a pasta pessoal. */
  readonly choose: (root?: string) => void;
  /** Pede uma pasta no diálogo do sistema (com o título dado), abre o projeto dela e o escolhe. */
  readonly open: (title: string) => void;
  /**
   * Pede uma pasta no diálogo do sistema (com o título dado) e a junta ao contexto escolhido: ela
   * ganha uma seção na barra. O porquê de não ter dado fica em `error`.
   */
  readonly attach: (title: string) => void;
  /** Por que o último projeto pedido não abriu (ou a última pasta não entrou no contexto). */
  readonly error: string | undefined;
}

/** O lugar como a barra o desenha. */
function groupOf(
  current: Project | undefined,
  { sandboxes, folders }: { readonly sandboxes: Sandboxes; readonly folders: readonly Located[] },
  wording: ReturnType<typeof useWording>,
): PlaceGroup {
  if (current === undefined)
    return {
      root: undefined,
      sandboxes: [],
      folders: [],
      header: { title: wording.personal, detail: wording.personalDetail },
    };
  return {
    root: current.path,
    sandboxes: sandboxes.of(current.path),
    folders: folders.map((folder) => ({ ...folder, sandboxes: sandboxes.of(folder.path) })),
    header: { title: current.name, detail: current.person ?? wording.noPerson },
  };
}

/** O projeto guardado, se ele ainda está aberto. */
function find(projects: readonly Project[], root: string): Project | undefined {
  return projects.find((project) => project.path === root);
}

/**
 * O contexto de que o projeto escolhido é pasta (uma pasta de outro contexto não é um contexto): o
 * principal dela, se está aberto e não é ele mesmo pasta de outro (para nunca trocar em círculo).
 */
function leaderOf(projects: readonly Project[], chosen: Project | undefined): Project | undefined {
  if (chosen?.primary === undefined) return undefined;
  const primary = find(projects, chosen.primary);
  return primary?.primary === undefined ? primary : undefined;
}

/**
 * O contexto do app: a pasta pessoal ou um dos projetos abertos, escolhido na faixa de contextos da
 * barra de título e lembrado neste aparelho. A barra lateral mostra só o que é dele, e a barra de atividades,
 * as janelas dele. Um projeto guardado que foi fechado cai na pasta pessoal; quando o principal do
 * contexto troca (ou a pessoa abre o principal de um repositório que é pasta de outro), vai junto; e
 * um projeto escolhido que é pasta de outro contexto dá lugar ao principal dele.
 */
export function usePlace(): Place {
  const wording = useWording();
  const opened = useOpened();
  const sandboxes = useSandboxes();
  const [root, setRoot] = useState(() => localStorage.getItem(KEY) ?? '');
  const [error, setError] = useState<string | undefined>();
  const projects = opened.state.status === 'ready' ? opened.state.projects : [];
  const choose = (next?: string): void => setRoot(next ?? '');
  useMoved(
    useCallback(
      ({ from, to }: Moved) => {
        if (from === root) setRoot(to);
      },
      [root],
    ),
  );
  const chosen = root === '' ? undefined : find(projects, root);
  const leader = leaderOf(projects, chosen);
  if (leader !== undefined) setRoot(leader.path);
  const current = leader ?? chosen;
  useEffect(() => {
    localStorage.setItem(KEY, root);
  }, [root]);
  const folders = useFolders(current?.path);
  return {
    opened,
    sandboxes,
    loading: opened.state.status === 'loading',
    current,
    key: current?.path ?? (opened.state.status === 'loading' ? root : ''),
    group: groupOf(current, { sandboxes, folders: folders.here }, wording),
    choose,
    open: (title) =>
      void opened.open(title).then(({ project, error: failed }) => {
        setError(failed?.message);
        if (project) choose(project.primary ?? project.path);
      }),
    attach: (title) => void folders.attach(title).then((failed) => setError(failed?.message)),
    error,
  };
}
