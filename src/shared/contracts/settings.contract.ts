import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import {
  appearanceSchema,
  findingSchema,
  fontSchema,
  languageSchema,
} from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

/** As pastas do usuário: a de configuração (`~/.imago`) e a privada. */
export const settingsContract = defineContract('settings', {
  validate: {
    input: z.strictObject({}),
    output: z.strictObject({ findings: z.array(findingSchema) }),
  },
  /** A aparência guardada em `config/appearance.yaml`. */
  appearance: { input: z.strictObject({}), output: appearanceSchema },
  /** Troca o tema (e o guarda em `config/appearance.yaml`). */
  theme: { input: z.strictObject({ theme: slugSchema }), output: appearanceSchema },
  /** Troca a fonte do app (`null` volta à padrão) e a guarda em `config/appearance.yaml`. */
  font: { input: z.strictObject({ font: fontSchema.nullable() }), output: appearanceSchema },
  /** Troca o idioma da interface (e o guarda em `config/appearance.yaml`). */
  language: { input: z.strictObject({ language: languageSchema }), output: appearanceSchema },
});
