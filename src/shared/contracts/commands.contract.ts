import { z } from 'zod';
import { commandLaneSchema, commandQueueSchema } from '../schemas/command.schema';
import { machineOccupancySchema } from '../schemas/machine.schema';
import { projectPathSchema } from '../schemas/project.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byProject = z.strictObject({ project: projectPathSchema });

/**
 * A fila de comandos de um projeto: os comandos de shell dos agentes que casam com os padrões do
 * projeto (`.verbo/commands.yaml`) esperam a vez deles, quantos o projeto deixar rodarem juntos. É
 * outra fila, separada da dos testes.
 */
export const commandsContract = defineContract('commands', {
  /** A configuração da fila do projeto (sem o arquivo, a padrão: nada espera). */
  settings: { input: byProject, output: commandQueueSchema },
  /** Grava a configuração da fila no `.verbo/commands.yaml` do projeto. */
  save: {
    input: z.strictObject({
      project: projectPathSchema,
      concurrency: commandQueueSchema.shape.concurrency.unwrap(),
      queued: commandQueueSchema.shape.queued.unwrap(),
    }),
    output: commandQueueSchema,
  },
  /** O que roda e o que espera na fila do projeto agora. */
  state: { input: byProject, output: commandLaneSchema },
  /**
   * Quanto o limite de comandos da máquina está ocupado, somando as filas de todos os projetos: os
   * comandos que rodam e os que esperam.
   */
  occupancy: { input: z.strictObject({}), output: machineOccupancySchema },
});

/** O que o servidor avisa da fila de comandos: `changed`, a de um projeto andou. */
export const commandsEvents = defineEvents('commands', { changed: byProject });
