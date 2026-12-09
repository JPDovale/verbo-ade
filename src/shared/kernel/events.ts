import type { z } from 'zod';
import type { AppError } from './error';
import { describeIssues } from './issues';
import { fail, ok, type Result } from './result';
import { tolerate } from './tolerant';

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

/** O que um evento lido pelo catálogo carrega, já validado. */
export interface Received {
  readonly data: unknown;
}

/**
 * Quem lê os eventos que chegam de fora (do processo principal, do gateway do modo web) pelo
 * catálogo: o que o evento de um canal carrega, validado pelo schema dele, ou `undefined` (um canal
 * fora do catálogo ou dados que não valem nunca chegam a quem ouve). Lê sem gerar código: a página
 * proíbe `new Function`, e o zod tentaria.
 */
export function eventReader(
  catalog: Catalog,
): (channel: string, data: unknown) => Received | undefined {
  const events = new Map<string, Event>(
    Object.values(catalog).flatMap((module) =>
      Object.values<Event>(module).map((event) => [event.channel, event] as const),
    ),
  );
  return (channel, data) => {
    const event = events.get(channel);
    const parsed = event ? tolerate(event.data, data, { jitless: true }) : undefined;
    return parsed?.success ? { data: parsed.data } : undefined;
  };
}

/**
 * O que um evento deste processo carrega, conferido pelo schema dele antes de sair aos clientes:
 * `invalid-event` quando não vale.
 */
export function eventData<E extends Event>(event: E, data: DataOf<E>): Result<unknown, AppError> {
  const parsed = event.data.safeParse(data);
  return parsed.success
    ? ok(parsed.data)
    : fail({ code: 'invalid-event', message: `${event.channel}: ${describeIssues(parsed.error)}` });
}
