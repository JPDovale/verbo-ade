import { z } from 'zod';
import { slugSchema } from './agent.schema';
import { waitsForSchema } from './machine.schema';

/**
 * A fila de comandos de um projeto (`.verbo/commands.yaml`): quais comandos de shell dos agentes
 * esperam a vez e quantos deles rodam ao mesmo tempo. Um padrão é um trecho do comando, e `*` vale
 * qualquer coisa (`pnpm test*`, `vitest`); um comando que não casa com nenhum roda na hora. Sem o
 * arquivo, nada espera.
 */
export const commandQueueSchema = z.strictObject({
  /** Quantos comandos da fila rodam ao mesmo tempo no projeto (1: um depois do outro). */
  concurrency: z.number().int().min(1).max(64).default(1),
  /** Os padrões dos comandos que esperam a vez. */
  queued: z.array(z.string().trim().min(1)).default([]),
});

export type CommandQueue = z.infer<typeof commandQueueSchema>;

/**
 * Um comando da fila: a chamada do agente, o texto, a pasta e desde quando ele roda (ou espera). Quem
 * espera, com um limite da máquina, diz por que espera agora (`waitsFor`).
 */
const queuedCommandSchema = z.strictObject({
  id: z.string(),
  command: z.string(),
  cwd: z.string(),
  since: z.string(),
  waitsFor: waitsForSchema.optional(),
});

export type QueuedCommand = z.infer<typeof queuedCommandSchema>;

/** A fila de comandos de um projeto agora: os que rodam e os que esperam, na ordem de chegada. */
export const commandLaneSchema = z.strictObject({
  running: z.array(queuedCommandSchema),
  waiting: z.array(queuedCommandSchema),
});

export type CommandLane = z.infer<typeof commandLaneSchema>;

/**
 * Um comando que um agente deixou rodando em background (fora da fila de comandos), nesta vida do
 * servidor: o chat que o iniciou, o texto, a pasta, quando começou e como está. Terminou sozinho:
 * `exited`, com o código (`null`: morto por um sinal de fora). Parado pela ferramenta ou pela
 * pessoa: `stopped`, com quem parou.
 */
export const backgroundCommandSchema = z.strictObject({
  id: z.string().min(1),
  chat: slugSchema,
  command: z.string().min(1),
  cwd: z.string().min(1),
  startedAt: z.string().min(1),
  status: z.enum(['running', 'exited', 'stopped']),
  code: z.number().int().nullable(),
  endedAt: z.string().min(1).optional(),
  stoppedBy: z.enum(['agent', 'person']).optional(),
});

export type BackgroundCommand = z.infer<typeof backgroundCommandSchema>;

/** Um comando de shell que o agente vai rodar: o id da chamada (o que o harness dá), o texto e a pasta. */
interface ShellCommand {
  readonly id: string;
  readonly command: string;
  readonly cwd: string;
}

/**
 * A fila de comandos do projeto, como o harness a vê: todo comando de shell do agente espera
 * `before` antes de rodar e avisa `after` (pelo id da chamada) quando termina.
 */
export interface CommandGate {
  readonly before: (command: ShellCommand) => Promise<void>;
  readonly after: (id: string) => void;
}

/** A fila de comandos de um turno, do lado de quem o abre: o portão para o harness e o fim do turno. */
export interface TurnCommands {
  readonly gate: CommandGate;
  /** O turno acabou: o que ele ainda segura (rodando ou esperando) sai da fila. */
  readonly close: () => void;
}
