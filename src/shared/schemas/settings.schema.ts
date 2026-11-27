import { z } from 'zod';
import { runtimeSchema, slugSchema } from './agent.schema';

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

/** `~/.verbo-ade/config/appearance.yaml`: a aparência, com a versão do formato do arquivo. */
export const appearanceFileSchema = appearanceSchema.extend({ version: z.literal(1) });

const [claudeCode, codex] = runtimeSchema.options;

/**
 * As últimas escolhas da caixa de mensagem de um chat novo: o modelo (e com ele o provedor), o
 * esforço, a conta e as aprovações de cada provedor. O que faltar (ou não servir mais) cai no padrão.
 */
export const composerSchema = z.strictObject({
  model: z.string().trim().min(1).max(100).optional(),
  effort: codex.shape.reasoningEffort.optional(),
  account: slugSchema.optional(),
  permissionMode: claudeCode.shape.permissionMode.optional(),
  approvalPolicy: codex.shape.approvalPolicy.optional(),
  sandbox: codex.shape.sandbox.optional(),
});

/**
 * `~/.verbo-ade/config/composer.yaml`: as escolhas da caixa de mensagem, menos a conta (que é de cada
 * máquina e mora na pasta privada), com a versão do formato do arquivo.
 */
export const composerFileSchema = composerSchema
  .omit({ account: true })
  .extend({ version: z.literal(1) });

/** `composer.yaml`, na pasta privada: a conta escolhida na caixa de mensagem, nesta máquina. */
export const accountFileSchema = z.strictObject({
  version: z.literal(1),
  account: slugSchema.optional(),
});

/** Um arquivo das pastas do usuário que não segue o formato esperado. */
export const findingSchema = z.strictObject({
  scope: z.enum(['config', 'private', 'project']),
  path: z.string(),
  message: z.string(),
});

export type Composer = z.infer<typeof composerSchema>;
export type Appearance = z.infer<typeof appearanceSchema>;
export type Language = z.infer<typeof languageSchema>;
export type Finding = z.infer<typeof findingSchema>;
