import { useCallback } from 'react';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type {
  Bounds,
  BrowserState,
  Destination,
  TabId,
} from '../../../../../shared/schemas/browser.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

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

/** O que a resposta de uma operação vira (todas devolvem o navegador como ficou). */
function viewOf(result: Result<BrowserState, AppError>): BrowserView {
  return result.ok
    ? { status: 'ready', state: result.value }
    : { status: 'failed', error: result.error };
}

/** A chave do recurso no store. */
const KEY = 'browser/state';

/** As abas, relidas a cada `browser:changed` (as páginas carregam e os agentes navegam sozinhos). */
const RESOURCE: Resource<BrowserView> = {
  load: () => window.verbo.browser.state({}).then(viewOf),
  watch: [{ channel: browserEvents.changed.channel }],
};

/**
 * O navegador embutido: as abas, relidas quando o processo principal avisa que ele mudou, e o que a
 * pessoa faz nelas (cada ação devolve as abas como ficaram, que aparecem na hora).
 */
export function useTabs(): Tabs {
  const { values, put } = useResources([KEY], () => RESOURCE);
  const view = values.get(KEY) ?? { status: 'loading' };
  const apply = useCallback(
    (result: Result<BrowserState, AppError>) => put(KEY, viewOf(result)),
    [put],
  );
  return {
    view,
    open: (url) => void window.verbo.browser.open(url === undefined ? {} : { url }).then(apply),
    select: (tab) => void window.verbo.browser.select({ tab }).then(apply),
    close: (tab) => void window.verbo.browser.close({ tab }).then(apply),
    go: (tab, to) => void window.verbo.browser.go({ tab, to }).then(apply),
    place: (bounds) => void window.verbo.browser.place({ bounds }).then(apply),
  };
}
