import { z } from 'zod';
import { slugSchema } from './agent.schema';

/** Os idiomas da interface: inglês (o padrão) e português. */
export const languageSchema = z.enum(['en', 'pt']);

/** O nome de uma família de fonte instalada no sistema (como o sistema a chama). */
export const fontSchema = z.string().trim().min(1).max(200);

/**
 * Como o app se apresenta: o tema (o id de um dos temas do renderer), a fonte (uma do sistema) e o
 * idioma da interface. Sem um deles, o padrão.
 */
export const appearanceSchema = z.strictObject({
  theme: slugSchema.optional(),
  font: fontSchema.optional(),
  language: languageSchema.optional(),
});

/** `~/.imago/config/appearance.yaml`: a aparência, com a versão do formato do arquivo. */
export const appearanceFileSchema = appearanceSchema.extend({ version: z.literal(1) });

/** Um arquivo das pastas do usuário que não segue o formato esperado. */
export const findingSchema = z.strictObject({
  scope: z.enum(['config', 'private']),
  path: z.string(),
  message: z.string(),
});

export type Appearance = z.infer<typeof appearanceSchema>;
export type Language = z.infer<typeof languageSchema>;
export type Finding = z.infer<typeof findingSchema>;
