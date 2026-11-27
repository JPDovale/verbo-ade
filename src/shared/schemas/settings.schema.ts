import { z } from 'zod';
import { slugSchema } from './agent.schema';

/** A aparência do app: o tema (o id de um dos temas do renderer; sem ele, o padrão). */
export const appearanceSchema = z.strictObject({
  theme: slugSchema.optional(),
});

/** `~/.imago/imago.yaml`: as preferências gerais, com a versão do formato da pasta. */
export const settingsFileSchema = z.strictObject({
  version: z.literal(1),
  appearance: appearanceSchema.optional(),
});

/** Um arquivo das pastas do usuário que não segue o formato esperado. */
export const findingSchema = z.strictObject({
  scope: z.enum(['config', 'private']),
  path: z.string(),
  message: z.string(),
});

export type SettingsFile = z.infer<typeof settingsFileSchema>;
export type Appearance = z.infer<typeof appearanceSchema>;
export type Finding = z.infer<typeof findingSchema>;
