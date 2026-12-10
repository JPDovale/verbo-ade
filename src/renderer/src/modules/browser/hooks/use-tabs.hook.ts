import { useCallback, useEffect, useState } from 'react';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import type {
  Bounds,
  BrowserState,
  BrowserTab,
  Destination,
  TabId,
} from '../../../../../shared/schemas/browser.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type BrowserView =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly state: BrowserState }
  | { readonly status: 'failed'; readonly error: AppError };

/**
 * O contexto de uma janela do navegador e o que ele lembra: as abas de cada contexto e a última que
 * cada um mostrou (de quem monta as mesas, que guarda isso de todos os contextos).
 */
export interface Scope {
  /** O contexto da janela (`''`, a Pessoal; um projeto, a raiz). */
  readonly key: string;
  /**
   * De que contexto é o chat dono de uma aba: a chave; `null`, de nenhum (o chat sumiu, ou o projeto
   * dele fechou); `undefined`, ainda não se sabe (a biblioteca carrega, ou falhou).
   */
  readonly ownerOf: (chat: string) => string | null | undefined;
  /** As abas sem dono (as da pessoa) e o contexto em que cada uma foi vista primeiro. */
  readonly claimed: Readonly<Record<string, string>>;
  /** As abas sem dono vistas agora pela primeira vez passam a ser deste contexto. */
  readonly claim: (tabs: readonly TabId[]) => void;
  /** A última aba que este contexto mostrou. */
  readonly last: TabId | undefined;
  /** Este contexto mostrou a aba. */
  readonly remember: (tab: TabId) => void;
}

export interface Tabs {
  readonly view: BrowserView;
  /** As abas do contexto, na ordem do navegador. */
  readonly tabs: readonly BrowserTab[];
  /**
   * A aba à mostra no contexto: a ativa do navegador, se é dele; senão a última que ele mostrou;
   * senão a última dele; nenhuma, sem abas.
   */
  readonly shown: BrowserTab | undefined;
  /** Abre uma aba (num endereço, ou em branco) e a põe à mostra. */
  readonly open: (url?: string) => void;
  readonly select: (tab: TabId) => void;
  readonly close: (tab: TabId) => void;
  /** Leva a aba a um endereço (ou a uma busca), ou anda no histórico dela. */
  readonly go: (tab: TabId, to: Destination) => void;
  /** Onde a aba à mostra no contexto aparece na janela do app; `null` a esconde. */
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
 * Se a aba é do contexto: a de um chat, pelo contexto do chat (sem saber ainda, de nenhum; de um chat
 * que sumiu ou de um projeto fechado, da Pessoal, para não ficar invisível); a da pessoa, pelo
 * contexto em que foi vista primeiro (nunca vista, é deste, que a vê agora).
 */
function ours(scope: Scope, tab: BrowserTab): boolean {
  if (tab.owner) {
    const owner = scope.ownerOf(tab.owner.chat);
    return (owner === null ? '' : owner) === scope.key;
  }
  return (scope.claimed[tab.id] ?? scope.key) === scope.key;
}

/** A aba à mostra entre as do contexto: a ativa, a última mostrada ou a última. */
function shownOf(
  tabs: readonly BrowserTab[],
  active: TabId | null | undefined,
  last: TabId | undefined,
): BrowserTab | undefined {
  return (
    tabs.find((tab) => tab.id === active) ?? tabs.find((tab) => tab.id === last) ?? tabs.at(-1)
  );
}

/**
 * O navegador embutido num contexto: as abas dele, relidas quando o processo principal avisa que o
 * navegador mudou, e o que a pessoa faz nelas (cada ação devolve as abas como ficaram, que aparecem na
 * hora). A área da janela mostra só a aba à mostra no contexto (nunca a de outro, mesmo ativa); as
 * abas da pessoa vistas pela primeira vez passam a ser do contexto.
 */
export function useTabs(scope: Scope): Tabs {
  const { values, put } = useResources([KEY], () => RESOURCE);
  const view = values.get(KEY) ?? { status: 'loading' };
  const state = view.status === 'ready' ? view.state : undefined;
  const tabs = (state?.tabs ?? []).filter((tab) => ours(scope, tab));
  const shown = shownOf(tabs, state?.active, scope.last);
  const shownId = shown?.id ?? null;
  const apply = useCallback(
    (result: Result<BrowserState, AppError>) => put(KEY, viewOf(result)),
    [put],
  );
  // Onde a área da janela está (`undefined`, ainda não contou): a área mostra a aba à mostra no
  // contexto, de novo a cada vez que uma das duas muda; a janela que sai não mostra nada.
  const [area, setArea] = useState<Bounds | null | undefined>();
  const send = useCallback(
    (bounds: Bounds | null, tab: TabId | null) =>
      void window.verbo.browser.place({ bounds, tab }).then(apply),
    [apply],
  );
  useEffect(() => {
    if (area !== undefined) send(area, shownId);
  }, [area, send, shownId]);
  useEffect(() => () => send(null, null), [send]);
  const { claim, remember, last } = scope;
  const unclaimed = tabs
    .flatMap((tab) => (tab.owner === null && scope.claimed[tab.id] === undefined ? [tab.id] : []))
    .join(' ');
  useEffect(() => {
    if (unclaimed !== '') claim(unclaimed.split(' '));
  }, [claim, unclaimed]);
  useEffect(() => {
    if (shownId !== null && shownId !== last) remember(shownId);
  }, [remember, shownId, last]);
  return {
    view,
    tabs,
    shown,
    open: (url) => void window.verbo.browser.open(url === undefined ? {} : { url }).then(apply),
    select: (tab) => void window.verbo.browser.select({ tab }).then(apply),
    close: (tab) => void window.verbo.browser.close({ tab }).then(apply),
    go: (tab, to) => void window.verbo.browser.go({ tab, to }).then(apply),
    place: setArea,
  };
}
