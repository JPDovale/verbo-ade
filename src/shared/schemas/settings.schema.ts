import { z } from 'zod';

/** `~/.imago/imago.yaml`: as preferências gerais, com a versão do formato da pasta. */
export const settingsFileSchema = z.strictObject({
  version: z.literal(1),
});

/** Um arquivo das pastas do usuário que não segue o formato esperado. */
export const findingSchema = z.strictObject({
  scope: z.enum(['config', 'private']),
  path: z.string(),
  message: z.string(),
});

export type SettingsFile = z.infer<typeof settingsFileSchema>;
export type Finding = z.infer<typeof findingSchema>;
