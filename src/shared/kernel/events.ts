import type { z } from 'zod';

/**
 * Um evento que o servidor (ou o processo principal) empurra aos clientes: o canal, derivado do
 * contrato do módulo, e o schema do que ele carrega.
 */
export interface Event<C extends string = string, D extends z.ZodType = z.ZodType> {
  readonly channel: C;
  readonly data: D;
}

type Schemas = Readonly<Record<string, z.ZodType>>;

export type Events<N extends string, S extends Schemas> = {
  readonly [K in keyof S & string]: Event<`${N}:${K}`, S[K]>;
};

/** O que um evento carrega. */
export type DataOf<E extends Event> = z.infer<E['data']>;

/** Os eventos de todos os módulos, por módulo (o catálogo que a ponte expõe). */
export type Catalog = Readonly<Record<string, Readonly<Record<string, Event>>>>;

type EventsIn<C extends Catalog> = { [M in keyof C]: C[M][keyof C[M]] }[keyof C];

/** Os canais de todos os eventos do catálogo. */
export type ChannelOf<C extends Catalog> = EventsIn<C>['channel'];

/** O que o evento de um canal carrega. */
export type DataAt<C extends Catalog, K extends ChannelOf<C>> = DataOf<
  Extract<EventsIn<C>, { readonly channel: K }>
>;

/**
 * Os eventos de um módulo: cada um ganha o canal `<namespace>:<evento>`, como as operações do
 * contrato. Nome de canal de evento nunca é escrito à mão em outro lugar (VERBO-S029).
 */
export function defineEvents<N extends string, S extends Schemas>(
  namespace: N,
  schemas: S,
): Events<N, S> {
  const events = Object.entries(schemas).map(([name, data]) => [
    name,
    { channel: `${namespace}:${name}`, data },
  ]);
  return Object.fromEntries(events) as Events<N, S>;
}
