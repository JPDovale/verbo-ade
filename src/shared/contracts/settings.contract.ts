import { z } from 'zod';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

/** As pastas do usuário: a de configuração (`~/.imago`) e a privada. */
export const settingsContract = defineContract('settings', {
  validate: {
    input: z.strictObject({}),
    output: z.strictObject({ findings: z.array(findingSchema) }),
  },
});
