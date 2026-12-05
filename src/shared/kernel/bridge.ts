import type { InputOf, Operation, OutputOf } from './contract';
import type { AppError } from './error';
import type { Catalog, ChannelOf, DataAt } from './events';
import type { Result } from './result';

/** O canal do IPC por onde o processo principal empurra os eventos à janela. */
export const EVENT_CHANNEL = 'verbo:event';

/** Como o preload chama o processo principal: `ipcRenderer.invoke`. */
export type Invoke = (channel: string, input: unknown) => Promise<unknown>;

/**
 * Como o preload assina um evento (pelo canal dele): o ouvinte recebe o que o evento carrega, já
 * validado. Devolve como deixar de ouvir.
 */
export type Subscribe = (channel: string, listener: (data: never) => void) => () => void;

/** O `window.verbo.on` tipado pelo catálogo: o canal de um evento e o que ele carrega. */
export type On<E extends Catalog> = <K extends ChannelOf<E>>(
  channel: K,
  listener: (data: DataAt<E, K>) => void,
) => () => void;

/** Sem eventos (uma ponte montada só com as operações): ninguém é avisado de nada. */
function silent(): () => void {
  return () => {};
}

type Contracts = Readonly<Record<string, Readonly<Record<string, Operation>>>>;

type Call<O> = O extends Operation
  ? (input: InputOf<O>) => Promise<Result<OutputOf<O>, AppError>>
  : never;

/** A API que o renderer enxerga em `window.verbo`: um método por operação de cada contrato. */
export type BridgeOf<C extends Contracts> = {
  readonly [M in keyof C]: { readonly [K in keyof C[M]]: Call<C[M][K]> };
};

/**
 * Monta a ponte a partir dos contratos: cada método invoca o canal da sua operação, e `on` assina
 * os eventos (sem `subscribe`, nenhum chega).
 */
export function bridgeOf<C extends Contracts>(
  contracts: C,
  invoke: Invoke,
  subscribe: Subscribe = silent,
): BridgeOf<C> & { readonly on: Subscribe } {
  const modules = Object.entries(contracts).map(([module, operations]) => [
    module,
    Object.fromEntries(
      Object.entries(operations).map(([name, operation]) => [
        name,
        (input: unknown) => invoke(operation.channel, input),
      ]),
    ),
  ]);
  return { ...(Object.fromEntries(modules) as BridgeOf<C>), on: subscribe };
}
