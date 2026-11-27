import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import { appearanceSchema, findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

/** As pastas do usuário: a de configuração (`~/.imago`) e a privada. */
export const settingsContract = defineContract('settings', {
  validate: {
    input: z.strictObject({}),
    output: z.strictObject({ findings: z.array(findingSchema) }),
  },
  /** A aparência guardada em `imago.yaml`. */
  appearance: { input: z.strictObject({}), output: appearanceSchema },
  /** Troca o tema (e o guarda em `imago.yaml`). */
  theme: { input: z.strictObject({ theme: slugSchema }), output: appearanceSchema },
});
