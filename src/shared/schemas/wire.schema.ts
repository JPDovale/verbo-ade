import { z } from 'zod';

/**
 * As versões do protocolo entre a interface e o servidor que este código fala. O cliente diz a
 * faixa dele no `hello`, e o servidor escolhe a mais nova em comum (ou recusa com
 * `protocol-mismatch`, em vez de quebrar no meio de uma chamada). A 2 traz os eventos (o quadro
 * `event`), as capacidades e o piloto do navegador por evento.
 */
export const PROTOCOL = { min: 2, max: 2 } as const;

/** O que uma ponta sabe fazer além do básico, dito no `hello` (cliente) e no `welcome` (servidor). */
export const CAPABILITIES = {
  /** O servidor empurra eventos (quadro `event`). */
  events: 'events',
  /** O cliente tem o navegador embutido e atende os pedidos dos agentes a ele. */
  pilot: 'browser.pilot',
} as const;

const errorSchema = z.strictObject({ code: z.string(), message: z.string() });

const rangeSchema = z.strictObject({ min: z.number().int(), max: z.number().int() });

/** Quem é o servidor: o id estável, o nome (da máquina, por padrão) e o que está rodando nele. */
export const serverInfoSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string(),
  /** A impressão do código do servidor: muda quando o app é atualizado, mesmo na mesma versão. */
  build: z.string(),
});

/**
 * O primeiro quadro do cliente: as versões do protocolo que ele fala (um número, no cliente
 * antigo), quem ele é e o que sabe fazer.
 */
const helloSchema = z.strictObject({
  type: z.literal('hello'),
  protocol: z.union([z.number().int(), rangeSchema]),
  client: z
    .strictObject({
      id: z.string().min(1).max(200),
      capabilities: z.array(z.string().min(1).max(100)).max(50),
    })
    .optional(),
});

/** Uma chamada de operação de contrato: o id, para casar a resposta, o canal e a entrada. */
const callSchema = z.strictObject({
  type: z.literal('call'),
  id: z.number().int().nonnegative(),
  channel: z.string().min(1),
  input: z.unknown(),
});

/** Os quadros que o cliente manda ao servidor. */
export const clientFrameSchema = z.discriminatedUnion('type', [helloSchema, callSchema]);

/** Os quadros que o servidor manda ao cliente (lidos com `tolerate`: campo novo não quebra). */
export const serverFrameSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('welcome'),
    /** A versão escolhida. */
    protocol: z.number().int(),
    /** As versões que o servidor fala. */
    range: rangeSchema,
    capabilities: z.array(z.string()),
    server: serverInfoSchema,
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
