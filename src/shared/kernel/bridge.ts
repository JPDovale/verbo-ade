import type { InputOf, Operation, OutputOf } from './contract';
import type { AppError } from './error';
import type { Result } from './result';

/** Como o preload chama o processo principal: `ipcRenderer.invoke`. */
export type Invoke = (channel: string, input: unknown) => Promise<unknown>;

type Contracts = Readonly<Record<string, Readonly<Record<string, Operation>>>>;

type Call<O> = O extends Operation
  ? (input: InputOf<O>) => Promise<Result<OutputOf<O>, AppError>>
  : never;

/** A API que o renderer enxerga em `window.verbo`: um método por operação de cada contrato. */
export type BridgeOf<C extends Contracts> = {
  readonly [M in keyof C]: { readonly [K in keyof C[M]]: Call<C[M][K]> };
};

/** Monta a ponte a partir dos contratos: cada método invoca o canal da sua operação. */
export function bridgeOf<C extends Contracts>(contracts: C, invoke: Invoke): BridgeOf<C> {
  const modules = Object.entries(contracts).map(([module, operations]) => [
    module,
    Object.fromEntries(
      Object.entries(operations).map(([name, operation]) => [
        name,
        (input: unknown) => invoke(operation.channel, input),
      ]),
    ),
  ]);
  return Object.fromEntries(modules) as BridgeOf<C>;
}
