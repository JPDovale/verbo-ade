import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { LOCAL_MACHINE } from '../../../../../shared/schemas/remote.schema';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { type Located, useFolders } from './use-folders.hook';
import { type Moved, useMoved } from './use-moved.hook';
import { useOpened, type Opened } from './use-opened.hook';
import { useSandboxes, type Sandboxes } from './use-sandboxes.hook';
import { useWording } from './use-wording.hook';

/** Onde o projeto escolhido fica guardado neste aparelho (a raiz dele; vazio, a pasta pessoal). */
const KEY = 'verbo-ade.place';

/**
 * A chave do projeto escolhido numa máquina: cada uma lembra o seu (duas podem ter a mesma raiz). A
 * local fica na chave de sempre, para ninguém perder o contexto que tinha.
 */
function keyOf(machine: string): string {
  return machine === LOCAL_MACHINE ? KEY : `${KEY}:${machine}`;
}

/** A máquina do lugar e o que fazer ao chegar nela. */
export interface PlaceOrigin {
  /** A máquina em foco (sem ela, a local): o contexto escolhido é lembrado por máquina. */
  readonly machine?: string | undefined;
  /**
   * O que fazer ao montar, quando a pessoa chegou por uma aba de outra máquina: escolher um contexto
   * (pela chave: `''`, a Pessoal) no lugar do guardado, ou pedir a pasta de um projeto novo.
   */
  readonly entry?:
    { readonly kind: 'context'; readonly key: string } | { readonly kind: 'open' } | undefined;
}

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
  /**
   * Pede uma pasta (com o título dado; no diálogo do sistema ou, numa máquina remota, no seletor do
   * app), abre o projeto dela e o escolhe.
   */
  readonly open: (title: string) => void;
  /**
   * Pede uma pasta (com o título dado, do mesmo jeito) e a junta ao contexto escolhido: ela ganha uma
   * seção na barra. O porquê de não ter dado fica em `error`.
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
 * A chave do contexto escolhido: a raiz do projeto ou `''`, a Pessoal; enquanto os projetos não
 * chegam, a guardada.
 */
function chosenKey(current: Project | undefined, loading: boolean, root: string): string {
  if (current !== undefined) return current.path;
  return loading ? root : '';
}

/** O contexto guardado da máquina, ou o pedido por quem chegou de uma aba de outra máquina. */
function rememberedOf(stored: string, entry: PlaceOrigin['entry']): string {
  return entry?.kind === 'context' ? entry.key : (localStorage.getItem(stored) ?? '');
}

/**
 * O pedido de quem chegou pelo + de outra máquina: a pasta de um projeto novo, pedida uma vez só, ao
 * montar, com o que valia ali.
 */
function useArrival(entry: PlaceOrigin['entry'], open: () => void): void {
  const arrival = useRef(entry?.kind === 'open' ? open : undefined);
  useEffect(() => {
    arrival.current?.();
    arrival.current = undefined;
  }, []);
}

/**
 * O contexto do app: a pasta pessoal ou um dos projetos abertos, escolhido na faixa de contextos da
 * barra de título e lembrado neste aparelho, por máquina. A barra lateral mostra só o que é dele, e a barra de atividades,
 * as janelas dele. Um projeto guardado que foi fechado cai na pasta pessoal; quando o principal do
 * contexto troca (ou a pessoa abre o principal de um repositório que é pasta de outro), vai junto; e
 * um projeto escolhido que é pasta de outro contexto dá lugar ao principal dele. Quem chega por uma
 * aba de outra máquina (`entry`) já cai no contexto dela, ou no pedido da pasta de um projeto novo.
 */
export function usePlace({ machine = LOCAL_MACHINE, entry }: PlaceOrigin = {}): Place {
  const wording = useWording();
  const opened = useOpened();
  const sandboxes = useSandboxes();
  const stored = keyOf(machine);
  const [root, setRoot] = useState(() => rememberedOf(stored, entry));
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
    localStorage.setItem(stored, root);
  }, [stored, root]);
  const folders = useFolders(current?.path);
  const open = (title: string): void =>
    void opened.open(title).then(({ project, error: failed }) => {
      setError(failed?.message);
      if (project) choose(project.primary ?? project.path);
    });
  useArrival(entry, () => open(wording.newContext));
  const loading = opened.state.status === 'loading';
  return {
    opened,
    sandboxes,
    loading,
    current,
    key: chosenKey(current, loading, root),
    group: groupOf(current, { sandboxes, folders: folders.here }, wording),
    choose,
    open,
    attach: (title) => void folders.attach(title).then((failed) => setError(failed?.message)),
    error,
  };
}
