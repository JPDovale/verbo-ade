import { z } from 'zod';
import {
  backgroundCommandSchema,
  commandLaneSchema,
  commandQueueSchema,
} from '../schemas/command.schema';
import { chatIdSchema } from '../schemas/chat.schema';
import { machineOccupancySchema } from '../schemas/machine.schema';
import { projectPathSchema } from '../schemas/project.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byProject = z.strictObject({ project: projectPathSchema });
const byChat = z.strictObject({ chat: chatIdSchema });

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
  /**
   * Os comandos em background que os agentes de um chat iniciaram (fora da fila), dos mais novos aos
   * mais antigos: os que rodam e os terminados que a máquina ainda guarda.
   */
  background: {
    input: byChat,
    output: z.strictObject({ commands: z.array(backgroundCommandSchema) }),
  },
  /** Para um comando em background (o grupo de processos inteiro) a pedido da pessoa. */
  halt: { input: z.strictObject({ id: z.string().min(1) }), output: backgroundCommandSchema },
});

/**
 * O que o servidor avisa da fila de comandos: `changed`, a de um projeto andou; `background`, um
 * comando em background de um chat começou, terminou ou foi parado (não a cada linha da saída).
 */
export const commandsEvents = defineEvents('commands', { changed: byProject, background: byChat });
