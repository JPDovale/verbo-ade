import { z } from 'zod';
import { storedFile } from '../kernel/stored';

/**
 * Um sistema de arquivos da máquina, em bytes: o da pasta privada (`private`: as worktrees, os
 * sandboxes e as vagas de testes) ou o da raiz de dados dos contêineres (`containers`), quando ela
 * está em outro. `used` é o ocupado (os blocos menos os livres), `free` o livre para quem usa e
 * `total` o tamanho dele.
 */
const machineVolumeSchema = z.strictObject({
  kind: z.enum(['private', 'containers']),
  used: z.number().nonnegative(),
  free: z.number().nonnegative(),
  total: z.number().positive(),
});

export type MachineVolume = z.infer<typeof machineVolumeSchema>;

/** Uma memória em bytes: a em uso e a total. */
const memorySchema = z.strictObject({
  used: z.number().nonnegative(),
  total: z.number().positive(),
});

/** Quantas GPUs o uso da máquina leva, no máximo (as mais usadas). */
export const GPU_LIMIT = 16;

/** Uma GPU da máquina agora: o nome do aparelho, o uso (0 a 100) e a memória dela, em bytes. */
const machineGpuSchema = z.strictObject({
  name: z.string().min(1),
  used: z.number().min(0).max(100),
  memory: memorySchema,
});

export type MachineGpu = z.infer<typeof machineGpuSchema>;

/**
 * O quanto a máquina do servidor gasta agora: a CPU de todos os núcleos (0 a 100, desde a leitura
 * anterior), quantos núcleos ela tem e a memória em uso e a total, em bytes. `disk`, a última leitura
 * dos sistemas de arquivos (de 5 em 5 minutos), o mais cheio primeiro; não vem antes da primeira
 * leitura, sem como ler, nem de um servidor mais velho. `gpu`, as GPUs da máquina lidas agora, a
 * mais usada primeiro; não vem sem GPU, sem a ferramenta que a lê, numa leitura que falhou, nem de um
 * servidor mais velho.
 */
export const machineUsageSchema = z.strictObject({
  cpu: z.number().min(0).max(100),
  cores: z.number().int().positive(),
  memory: memorySchema,
  disk: z.array(machineVolumeSchema).min(1).max(2).optional(),
  gpu: z.array(machineGpuSchema).min(1).max(GPU_LIMIT).optional(),
});

export type MachineUsage = z.infer<typeof machineUsageSchema>;

/** Quantas execuções de testes, ou sandboxes no ar, rodam juntas nesta máquina (o teto do limite por projeto). */
const jobsLimitSchema = z.number().int().min(1).max(20);

/** Quantos comandos da fila rodam juntos nesta máquina (o teto da fila de comandos de um projeto). */
const commandsLimitSchema = z.number().int().min(1).max(64);

/**
 * Quantos comandos em background dos agentes rodam juntos nesta máquina (fora da fila de comandos):
 * sempre um número, sem "sem limite".
 */
const backgroundLimitSchema = z.number().int().min(1).max(32);

/** O limite de comandos em background de quem não escolheu (sem a chave no `machine.yaml`). */
export const BACKGROUND_LIMIT = 8;

/**
 * Os limites desta máquina, somando todos os projetos: quantas execuções de testes, quantos
 * sandboxes no ar e quantos comandos da fila ao mesmo tempo. `null`: sem limite (só o do projeto).
 * `background`, os comandos em background dos agentes: o servidor sempre o manda (um mais velho, não);
 * gravando, sem ele fica o do arquivo.
 */
export const machineLimitsSchema = z.strictObject({
  tests: jobsLimitSchema.nullable(),
  sandboxes: jobsLimitSchema.nullable(),
  commands: commandsLimitSchema.nullable(),
  background: backgroundLimitSchema.optional(),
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
 * desta máquina): os limites, cada um opcional. Uma chave ausente é sem limite (a de `background`, o
 * padrão dela).
 */
const machineFileSchema = z.strictObject({
  version: z.literal(1),
  limits: z.strictObject({
    tests: jobsLimitSchema.optional(),
    sandboxes: jobsLimitSchema.optional(),
    commands: commandsLimitSchema.optional(),
    background: backgroundLimitSchema.optional(),
  }),
});

export const machineFileStored = storedFile(machineFileSchema, 1, {});

/**
 * Por que um trabalho espera na fila agora: a fila do próprio projeto está cheia (`project`), ou o
 * projeto tem vaga e só o limite da máquina o barra (`machine`).
 */
export const waitsForSchema = z.enum(['project', 'machine']);

export type WaitsFor = z.infer<typeof waitsForSchema>;
