import { z } from 'zod';

/**
 * A versão do protocolo entre a interface e o servidor. Sobe quando uma mudança nos contratos ou nos
 * quadros deixa uma ponta incapaz de falar com a outra: aí a conexão é recusada com
 * `protocol-mismatch` em vez de quebrar no meio de uma chamada.
 */
export const PROTOCOL = 1;

const errorSchema = z.strictObject({ code: z.string(), message: z.string() });

/** Quem é o servidor: o id estável, o nome (da máquina, por padrão) e o que está rodando nele. */
export const serverInfoSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string(),
  /** A impressão do código do servidor: muda quando o app é atualizado, mesmo na mesma versão. */
  build: z.string(),
});

/** O primeiro quadro de um cliente já pareado (o token só é exigido fora do socket local). */
const helloSchema = z.strictObject({
  type: z.literal('hello'),
  protocol: z.number().int(),
  token: z.string().min(1).optional(),
});

/** O primeiro quadro de uma máquina nova: o código de pareamento e o nome dela. */
const pairSchema = z.strictObject({
  type: z.literal('pair'),
  protocol: z.number().int(),
  code: z.string().min(1),
  device: z.string().min(1).max(80),
});

/** Uma chamada de operação de contrato: o id, para casar a resposta, o canal e a entrada. */
const callSchema = z.strictObject({
  type: z.literal('call'),
  id: z.number().int().nonnegative(),
  channel: z.string().min(1),
  input: z.unknown(),
});

/** Os quadros que o cliente manda ao servidor. */
export const clientFrameSchema = z.discriminatedUnion('type', [
  helloSchema,
  pairSchema,
  callSchema,
]);

/** Os quadros que o servidor manda ao cliente. */
export const serverFrameSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('welcome'),
    protocol: z.number().int(),
    server: serverInfoSchema,
  }),
  z.strictObject({
    type: z.literal('paired'),
    protocol: z.number().int(),
    server: serverInfoSchema,
    token: z.string().min(1),
  }),
  z.strictObject({ type: z.literal('refused'), error: errorSchema }),
  z.strictObject({
    type: z.literal('reply'),
    id: z.number().int().nonnegative(),
    result: z.union([
      z.strictObject({ ok: z.literal(true), value: z.unknown() }),
      z.strictObject({ ok: z.literal(false), error: errorSchema }),
    ]),
  }),
  z.strictObject({ type: z.literal('event'), name: z.string().min(1), data: z.unknown() }),
]);

export type ServerInfo = z.infer<typeof serverInfoSchema>;
export type ClientFrame = z.infer<typeof clientFrameSchema>;
export type ServerFrame = z.infer<typeof serverFrameSchema>;
