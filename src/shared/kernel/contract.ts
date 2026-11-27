import type { z } from 'zod';

/** Uma operação do IPC: o canal, derivado do contrato, e os schemas da entrada e da saída. */
export interface Operation<I extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType> {
  readonly channel: string;
  readonly input: I;
  readonly output: O;
}

interface OperationSchemas {
  readonly input: z.ZodType;
  readonly output: z.ZodType;
}

type Schemas = Readonly<Record<string, OperationSchemas>>;

export type Contract<S extends Schemas> = {
  readonly [K in keyof S]: Operation<S[K]['input'], S[K]['output']>;
};

export type InputOf<O extends Operation> = z.infer<O['input']>;
export type OutputOf<O extends Operation> = z.infer<O['output']>;

/**
 * O contrato de um módulo: cada operação ganha o canal `<namespace>:<operação>`. Nome de canal
 * nunca é escrito à mão em outro lugar (VERBO-S004).
 */
export function defineContract<S extends Schemas>(namespace: string, schemas: S): Contract<S> {
  const operations = Object.entries(schemas).map(([name, schema]) => [
    name,
    { channel: `${namespace}:${name}`, input: schema.input, output: schema.output },
  ]);
  return Object.fromEntries(operations) as Contract<S>;
}
