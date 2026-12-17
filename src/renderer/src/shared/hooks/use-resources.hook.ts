import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { verboEvents } from '../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../shared/contracts/host.contract';
import type { ChannelOf, DataAt } from '../../../../shared/kernel/events';

type Catalog = typeof verboEvents;
type Channel = ChannelOf<Catalog>;

/** Um evento que faz o recurso ser relido: o canal e, se só alguns contam, quais (pelo que carregam). */
export type Watch = {
  [K in Channel]: {
    readonly channel: K;
    readonly when?: (data: DataAt<Catalog, K>) => boolean;
  };
}[Channel];

/** Como ler um recurso e quando relê-lo. */
export interface Resource<T> {
  /** Lê o recurso; recebe o valor que já se tem (para ler só o que veio depois, com um cursor). */
  readonly load: (current: T | undefined) => Promise<T>;
  /**
   * Os eventos que fazem o recurso ser relido (a volta da conexão sempre faz, e a desistência dela
   * também: a leitura sem o servidor passa a falhar com um erro a mostrar).
   */
  readonly watch: readonly Watch[];
  /** Se dois valores são o mesmo (sem mudança, ninguém redesenha); por padrão, o mesmo JSON. */
  readonly same?: (one: T, other: T) => boolean;
}

/** Um recurso na memória, dividido por todos que o mostram agora. */
interface Entry {
  value: unknown;
  readonly resource: Resource<unknown>;
  readonly listeners: Set<() => void>;
  readonly off: (() => void)[];
  /** A leitura em andamento (e as que vierem enquanto ela anda viram mais uma, no fim). */
  running: Promise<void> | undefined;
  again: boolean;
  alive: boolean;
}

/** A ponte de que o store é: a de `window.verbo`. */
type Bridge = typeof window.verbo;

/** Um recurso por chave, enquanto alguém o mostra. */
type Store = Map<string, Entry>;

/**
 * Os stores, um por ponte: o app tem uma só; uma spec que monta outra começa com o store vazio (o
 * que a anterior leu não vaza).
 */
const stores = new WeakMap<Bridge, Store>();

function storeOf(bridge: Bridge): Store {
  const known = stores.get(bridge);
  if (known) return known;
  const store: Store = new Map();
  stores.set(bridge, store);
  return store;
}

function sameJson(one: unknown, other: unknown): boolean {
  return one === other || JSON.stringify(one) === JSON.stringify(other);
}

/**
 * A leitura do recurso; a que falha (inclusive a que lança antes de devolver a promise) fica com o
 * valor que já se tinha. Lançar na hora não pode escapar: a leitura acabaria antes de começar, e a
 * chave ficaria presa a uma leitura que já falhou.
 */
function loaded(entry: Entry): Promise<unknown> {
  try {
    return entry.resource.load(entry.value).catch(() => entry.value);
  } catch {
    return Promise.resolve(entry.value);
  }
}

/** Lê o recurso de novo; uma leitura pedida no meio de outra vira mais uma, logo depois dela. */
function refresh(entry: Entry): Promise<void> {
  if (entry.running) {
    entry.again = true;
    return entry.running;
  }
  const same = entry.resource.same ?? sameJson;
  const run = async (): Promise<void> => {
    try {
      do {
        entry.again = false;
        const next = await loaded(entry);
        if (!entry.alive) return;
        if (entry.value === undefined || next === undefined || !same(entry.value, next)) {
          entry.value = next;
          entry.listeners.forEach((listener) => listener());
        }
      } while (entry.again && entry.alive);
    } finally {
      // Na mesma passada em que o laço acaba: um `.finally` de fora rodaria uma volta depois, e um
      // `reload` pedido nesse meio só marcaria `again` numa leitura que já acabou (e se perderia).
      entry.running = undefined;
    }
  };
  entry.running = run();
  return entry.running;
}

/** Põe um valor que já se sabe (a resposta de uma ação) no recurso, para todos que o mostram. */
function put(store: Store, key: string, value: unknown): void {
  const entry = store.get(key);
  if (!entry) return;
  const same = entry.resource.same ?? sameJson;
  if (entry.value !== undefined && same(entry.value, value)) return;
  entry.value = value;
  entry.listeners.forEach((listener) => listener());
}

/** O primeiro que mostra o recurso o lê e passa a ouvir os eventos dele. */
function attach(
  bridge: Bridge,
  key: string,
  resource: Resource<unknown>,
  listener: () => void,
): void {
  const store = storeOf(bridge);
  const known = store.get(key);
  if (known) {
    known.listeners.add(listener);
    return;
  }
  const entry: Entry = {
    value: undefined,
    resource,
    listeners: new Set([listener]),
    off: [],
    running: undefined,
    again: false,
    alive: true,
  };
  store.set(key, entry);
  const watches: readonly Watch[] = [
    ...resource.watch,
    { channel: hostEvents.restored.channel },
    { channel: hostEvents.unreachable.channel },
  ];
  for (const watch of watches) {
    const when = watch.when as ((data: unknown) => boolean) | undefined;
    entry.off.push(
      bridge.on(watch.channel, (data: unknown) => {
        if (when === undefined || when(data)) void refresh(entry);
      }),
    );
  }
  void refresh(entry);
}

/** O último que deixa de mostrar o recurso o tira da memória (e para de ouvir os eventos). */
function detach(store: Store, key: string, listener: () => void): void {
  const entry = store.get(key);
  if (!entry) return;
  entry.listeners.delete(listener);
  if (entry.listeners.size > 0) return;
  entry.alive = false;
  entry.off.forEach((off) => off());
  store.delete(key);
}

interface Snapshot<T> {
  readonly store: Store | undefined;
  readonly keys: string;
  readonly values: readonly unknown[];
  readonly map: ReadonlyMap<string, T>;
}

/**
 * Recursos do servidor (ou do processo principal) divididos por quem os mostra: cada chave é lida
 * uma vez, por quem a mostra primeiro, e relida quando chega um dos eventos dela (ou quando a
 * conexão volta), para todos ao mesmo tempo. Sai da memória quando ninguém mais a mostra. `values`
 * tem o que já chegou de cada chave; `reload` relê uma chave na hora (depois de uma ação); `put` põe
 * nela um valor que a ação já devolveu.
 */
export function useResources<T>(
  keys: readonly string[],
  resourceOf: (key: string) => Resource<T>,
): {
  readonly values: ReadonlyMap<string, T>;
  readonly reload: (key: string) => Promise<void>;
  readonly put: (key: string, value: T) => void;
} {
  const joined = keys.join('\n');
  const bridge = window.verbo;
  const current = useRef(resourceOf);
  useEffect(() => {
    current.current = resourceOf;
  });
  const snapshot = useRef<Snapshot<T>>({
    store: undefined,
    keys: '',
    values: [],
    map: new Map(),
  });
  const subscribe = useCallback(
    (listener: () => void) => {
      const list = joined === '' ? [] : joined.split('\n');
      list.forEach((key) =>
        attach(bridge, key, current.current(key) as Resource<unknown>, listener),
      );
      const store = storeOf(bridge);
      return () => list.forEach((key) => detach(store, key, listener));
    },
    [bridge, joined],
  );
  const read = (): ReadonlyMap<string, T> => {
    const list = joined === '' ? [] : joined.split('\n');
    const store = storeOf(bridge);
    const values = list.map((key) => store.get(key)?.value);
    const last = snapshot.current;
    if (
      last.store === store &&
      last.keys === joined &&
      values.every((value, index) => value === last.values[index])
    )
      return last.map;
    const map = new Map<string, T>();
    list.forEach((key, index) => {
      const value = values[index];
      if (value !== undefined) map.set(key, value as T);
    });
    snapshot.current = { store, keys: joined, values, map };
    return map;
  };
  const values = useSyncExternalStore(subscribe, read);
  const reload = useCallback(
    (key: string) => {
      const entry = storeOf(bridge).get(key);
      return entry ? refresh(entry) : Promise.resolve();
    },
    [bridge],
  );
  const place = useCallback((key: string, value: T) => put(storeOf(bridge), key, value), [bridge]);
  return { values, reload, put: place };
}
