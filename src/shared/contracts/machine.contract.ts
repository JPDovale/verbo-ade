import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';
import { machineLimitsSchema, machineUsageSchema } from '../schemas/machine.schema';

/**
 * A máquina onde o servidor roda: o quanto ela gasta de CPU e de memória agora, e quantos trabalhos
 * (execuções de testes, sandboxes no ar, comandos da fila) rodam ao mesmo tempo nela, somando todos
 * os projetos.
 */
export const machineContract = defineContract('machine', {
  usage: { input: z.strictObject({}), output: machineUsageSchema },
  /** Os limites desta máquina (sem o `machine.yaml`, os três sem limite). */
  limits: { input: z.strictObject({}), output: machineLimitsSchema },
  /** Grava os três limites (o arquivo inteiro) e devolve os gravados. */
  limit: { input: machineLimitsSchema, output: machineLimitsSchema },
});

/** O que o servidor avisa da máquina: `changed`, os limites mudaram. */
export const machineEvents = defineEvents('machine', { changed: z.strictObject({}) });
