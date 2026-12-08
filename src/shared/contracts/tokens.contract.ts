import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';
import { tokensSummarySchema } from '../schemas/tokens.schema';

/** O uso de tokens desta máquina, gravado a cada turno na pasta privada (nada vai para os projetos). */
export const tokensContract = defineContract('tokens', {
  /**
   * O uso dos últimos `days` dias (contando hoje), com os dias no fuso de quem pede (um nome da
   * IANA): por dia e conta, e as fatias por conta, agente, modelo e projeto.
   */
  summary: {
    input: z.strictObject({
      days: z.number().int().min(1).max(366),
      timeZone: z.string().min(1).max(64),
    }),
    output: tokensSummarySchema,
  },
});

/** O que o servidor avisa do uso: `changed`, um turno terminou e o consumo dele foi gravado. */
export const tokensEvents = defineEvents('tokens', { changed: z.strictObject({}) });
