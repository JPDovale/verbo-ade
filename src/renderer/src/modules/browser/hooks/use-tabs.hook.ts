import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type {
  Bounds,
  BrowserState,
  Destination,
  TabId,
} from '../../../../../shared/schemas/browser.schema';

/** De quanto em quanto tempo as abas são relidas (as páginas carregam e os agentes navegam sozinhos). */
const POLL_MS = 500;

type BrowserView =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly state: BrowserState }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Tabs {
  readonly view: BrowserView;
  /** Abre uma aba (num endereço, ou em branco) e a põe à mostra. */
  readonly open: (url?: string) => void;
  readonly select: (tab: TabId) => void;
  readonly close: (tab: TabId) => void;
  /** Leva a aba a um endereço (ou a uma busca), ou anda no histórico dela. */
  readonly go: (tab: TabId, to: Destination) => void;
  /** Onde a página à mostra aparece na janela do app; `null` a esconde. */
  readonly place: (bounds: Bounds | null) => void;
}

/** O mesmo estado (as mesmas abas, do mesmo jeito). */
function same(one: BrowserView, other: BrowserView): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** O que a resposta de uma operação vira (todas devolvem o navegador como ficou). */
function viewOf(result: Result<BrowserState, AppError>): BrowserView {
  return result.ok
    ? { status: 'ready', state: result.value }
    : { status: 'failed', error: result.error };
}

/** O navegador embutido: as abas, relidas a cada `poll` milissegundos, e o que a pessoa faz nelas. */
export function useTabs(poll = POLL_MS): Tabs {
  const [view, setView] = useState<BrowserView>({ status: 'loading' });
  const apply = useCallback((result: Result<BrowserState, AppError>) => {
    const next = viewOf(result);
    setView((current) => (same(current, next) ? current : next));
  }, []);
  useEffect(() => {
    const reload = (): void => void window.verbo.browser.state({}).then(apply);
    reload();
    const timer = setInterval(reload, poll);
    return () => clearInterval(timer);
  }, [apply, poll]);
  return {
    view,
    open: (url) => void window.verbo.browser.open(url === undefined ? {} : { url }).then(apply),
    select: (tab) => void window.verbo.browser.select({ tab }).then(apply),
    close: (tab) => void window.verbo.browser.close({ tab }).then(apply),
    go: (tab, to) => void window.verbo.browser.go({ tab, to }).then(apply),
    place: (bounds) => void window.verbo.browser.place({ bounds }).then(apply),
  };
}
