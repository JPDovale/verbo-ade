import { z } from 'zod';
import { storedFile } from '../kernel/stored';

/**
 * O quanto a máquina do servidor gasta agora: a CPU de todos os núcleos (0 a 100, desde a leitura
 * anterior), quantos núcleos ela tem e a memória em uso e a total, em bytes.
 */
export const machineUsageSchema = z.strictObject({
  cpu: z.number().min(0).max(100),
  cores: z.number().int().positive(),
  memory: z.strictObject({ used: z.number().nonnegative(), total: z.number().positive() }),
});

export type MachineUsage = z.infer<typeof machineUsageSchema>;

/** Quantas execuções de testes, ou sandboxes no ar, rodam juntas nesta máquina (o teto do limite por projeto). */
const jobsLimitSchema = z.number().int().min(1).max(20);

/** Quantos comandos da fila rodam juntos nesta máquina (o teto da fila de comandos de um projeto). */
const commandsLimitSchema = z.number().int().min(1).max(64);

/**
 * Os limites desta máquina, somando todos os projetos: quantas execuções de testes, quantos
 * sandboxes no ar e quantos comandos da fila ao mesmo tempo. `null`: sem limite (só o do projeto).
 */
export const machineLimitsSchema = z.strictObject({
  tests: jobsLimitSchema.nullable(),
  sandboxes: jobsLimitSchema.nullable(),
  commands: commandsLimitSchema.nullable(),
});

export type MachineLimits = z.infer<typeof machineLimitsSchema>;

/**
 * Quanto um dos limites da máquina está ocupado agora, somando todos os projetos: quantos rodam
 * (ocupam uma vaga do limite) e quantos esperam na fila.
 */
export const machineOccupancySchema = z.strictObject({
  running: z.number().int().min(0),
  queued: z.number().int().min(0),
});

export type MachineOccupancy = z.infer<typeof machineOccupancySchema>;

/**
 * O `machine.yaml` da pasta privada (nunca versionada: o número vale para os núcleos e a memória
 * desta máquina): os limites, cada um opcional. Uma chave ausente é sem limite.
 */
const machineFileSchema = z.strictObject({
  version: z.literal(1),
  limits: z.strictObject({
    tests: jobsLimitSchema.optional(),
    sandboxes: jobsLimitSchema.optional(),
    commands: commandsLimitSchema.optional(),
  }),
});

export const machineFileStored = storedFile(machineFileSchema, 1, {});

/**
 * Por que um trabalho espera na fila agora: a fila do próprio projeto está cheia (`project`), ou o
 * projeto tem vaga e só o limite da máquina o barra (`machine`).
 */
export const waitsForSchema = z.enum(['project', 'machine']);

export type WaitsFor = z.infer<typeof waitsForSchema>;
