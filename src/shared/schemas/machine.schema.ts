import { z } from 'zod';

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
