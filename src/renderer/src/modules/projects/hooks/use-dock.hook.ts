import { useSyncExternalStore } from 'react';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useSandboxes } from './use-sandboxes.hook';
import { useTests } from './use-tests.hook';

/** Onde fica guardado, neste aparelho, se a seção está recolhida. */
const KEY = 'verbo-ade.dock';

/** O aviso de que a pessoa recolheu ou abriu a seção: as outras janelas acompanham. */
const CHANGED = 'verbo-ade:dock';

/** De que conversa a seção é: o projeto, as pastas em que ela trabalha e os chats dela. */
export interface DockSource {
  /** O projeto do chat aberto (a raiz dele, ou a pasta de sandbox escolhida). */
  readonly project: string;
  /** Onde o chat e os agentes dele trabalham: a cópia de cada tarefa ou o projeto. */
  readonly folders: readonly string[];
  readonly chats: readonly string[];
  /** As branches das cópias das tarefas da conversa. */
  readonly branches: readonly string[];
  /**
   * Quando a conversa começou: as pastas e as branches dela só contam execuções de testes a partir
   * daí (um nome de branch reaparece em outra tarefa depois de apagado ou renomeado).
   */
  readonly since?: string | undefined;
  /** Mostra a janela do navegador do app (sem ele, só a aba é aberta). */
  readonly onBrowse?: (() => void) | undefined;
}

export interface Dock {
  /** Os sandboxes das pastas da conversa que já subiram alguma vez. */
  readonly sandboxes: readonly Sandbox[];
  /** As worktrees da conversa em que nenhum sandbox foi iniciado. */
  readonly worktrees: readonly Sandbox[];
  /** Todas as execuções de testes da conversa: as que andam primeiro, depois as terminadas. */
  readonly runs: readonly TestRun[];
  /** Por que os testes não chegaram, se não chegaram. */
  readonly failed: string | undefined;
  readonly open: boolean;
  readonly toggle: () => void;
  readonly start: (id: string) => void;
  readonly stop: (id: string) => void;
  readonly cancel: (id: string) => void;
  /** Abre a porta (desta máquina) no navegador do app. */
  readonly visit: (port: number) => void;
}

/** Um sandbox entra quando já subiu: tem portas reservadas ou não está parado. */
function started(sandbox: Sandbox): boolean {
  if (sandbox.kind === 'worktree') return false;
  return sandbox.status !== 'stopped' || Object.keys(sandbox.ports).length > 0;
}

function live(run: TestRun): boolean {
  return run.status === 'queued' || run.status === 'running';
}

function subscribe(listen: () => void): () => void {
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}

function isOpen(): boolean {
  return localStorage.getItem(KEY) !== 'closed';
}

/** Se a seção está aberta: igual em todas as janelas, e lembrado quando o app volta. */
function useOpen(): { readonly open: boolean; readonly toggle: () => void } {
  const open = useSyncExternalStore(subscribe, isOpen);
  return {
    open,
    toggle: () => {
      localStorage.setItem(KEY, open ? 'closed' : 'open');
      window.dispatchEvent(new Event(CHANGED));
    },
  };
}

/** A seção lateral de um chat: o sandbox em que ele trabalha e os testes dele, relidos sozinhos. */
export function useDock(source: DockSource): Dock {
  const all = useSandboxes();
  const listed = all.state.status === 'ready' ? all.state.sandboxes : [];
  // As pastas da conversa e as que um chat dela criou (ou subiu por um caminho) para iterar.
  const own = listed.filter(
    (sandbox) =>
      source.folders.includes(sandbox.path) ||
      (sandbox.chat !== undefined && source.chats.includes(sandbox.chat)),
  );
  const sandboxes = own.filter(started);
  // A fila é do projeto (a raiz): numa pasta de sandbox, é o registro dele que diz qual é.
  const root = listed.find((sandbox) => sandbox.path === source.project)?.project ?? source.project;
  // A raiz do projeto é de todo mundo: pelo código, só contam as cópias da conversa e as pastas e
  // branches dos sandboxes dela.
  const tests = useTests(root, undefined, {
    chats: source.chats,
    sources: [
      ...new Set([
        ...source.folders.filter((folder) => folder !== root),
        ...sandboxes.map((sandbox) => sandbox.path),
      ]),
    ],
    branches: [
      ...new Set([
        ...source.branches,
        ...sandboxes.flatMap((sandbox) => (sandbox.branch === null ? [] : [sandbox.branch])),
      ]),
    ],
    since: source.since,
  });
  const runs = tests.state.status === 'ready' ? tests.state.board.runs : [];
  return {
    sandboxes,
    worktrees: own.filter((sandbox) => sandbox.kind === 'worktree'),
    failed: tests.state.status === 'failed' ? tests.state.error.message : undefined,
    runs: [...runs.filter(live), ...runs.filter((run) => !live(run))],
    ...useOpen(),
    start: (id) => void all.start(id),
    stop: (id) => void all.stop(id),
    cancel: (id) => void tests.cancel(id),
    visit: (port) => {
      void window.verbo.browser.open({ url: `http://localhost:${String(port)}` });
      source.onBrowse?.();
    },
  };
}
