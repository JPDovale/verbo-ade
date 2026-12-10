import { z } from 'zod';
import {
  boundsSchema,
  browserCommandSchema,
  browserReplySchema,
  browserStateSchema,
  destinationSchema,
  pilotIdSchema,
  tabIdSchema,
} from '../schemas/browser.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byTab = z.strictObject({ tab: tabIdSchema });

/**
 * O navegador embutido. Ele mora na interface (o processo principal do Electron, com uma página de
 * verdade que a pessoa usa na janela do navegador), e as operações das abas são atendidas lá. Os
 * agentes rodam no servidor: o servidor manda o pedido ao navegador pelo evento `command` (à
 * interface que se apresentou com a capacidade de piloto), e a interface devolve o que fez
 * (`answer`, atendida no servidor).
 */
export const browserContract = defineContract('browser', {
  /** As abas, a que está à mostra e quantas vezes um agente mexeu nele. */
  state: { input: z.strictObject({}), output: browserStateSchema },
  /** Abre uma aba (num endereço, ou em branco) e a põe à mostra. */
  open: {
    input: z.strictObject({ url: z.string().min(1).max(8000).optional() }),
    output: browserStateSchema,
  },
  /** Põe uma aba à mostra. */
  select: { input: byTab, output: browserStateSchema },
  /** Fecha uma aba. */
  close: { input: byTab, output: browserStateSchema },
  /** Leva uma aba a um endereço, ou anda no histórico dela (voltar, avançar, recarregar, parar). */
  go: {
    input: z.strictObject({ tab: tabIdSchema, to: destinationSchema }),
    output: browserStateSchema,
  },
  /**
   * Onde a aba dada aparece na janela do app (a área da janela do navegador do contexto, que mostra a
   * aba à mostra nele, não a ativa); `bounds` ou `tab` nulos, ou uma aba que não existe, não mostram
   * nada (a janela do navegador fechou, saiu da tela ou o contexto não tem aba).
   */
  place: {
    input: z.strictObject({ bounds: boundsSchema.nullable(), tab: tabIdSchema.nullable() }),
    output: browserStateSchema,
  },
  /** A resposta da interface a um pedido; `false` quando ninguém esperava mais por ela. */
  answer: {
    input: z.strictObject({ id: browserCommandSchema.shape.id, reply: browserReplySchema }),
    output: z.strictObject({ delivered: z.boolean() }),
  },
});

/**
 * O que se avisa do navegador: `changed`, as abas mudaram (o processo principal avisa a janela);
 * `command`, um pedido de agente ao navegador, para a interface `pilot` (o servidor avisa).
 */
export const browserEvents = defineEvents('browser', {
  changed: z.strictObject({}),
  command: z.strictObject({ pilot: pilotIdSchema, command: browserCommandSchema }),
});
