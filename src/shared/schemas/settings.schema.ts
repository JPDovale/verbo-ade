import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { slugSchema } from './agent.schema';

/** Os idiomas da interface: inglês (o padrão) e português. */
export const languageSchema = z.enum(['en', 'pt']);

/** O nome de uma família de fonte instalada no sistema (como o sistema a chama). */
export const fontSchema = z.string().trim().min(1).max(200);

/**
 * Como o app se apresenta: o tema (o id de um dos temas do renderer), a fonte (uma do sistema), o
 * idioma da interface e o pacote de ícones (um dos embutidos ou um de `icons/`). Sem um deles, o
 * padrão.
 */
export const appearanceSchema = z.strictObject({
  theme: slugSchema.optional(),
  font: fontSchema.optional(),
  language: languageSchema.optional(),
  icons: slugSchema.optional(),
});

/** `~/.verbo-ade/config/appearance.yaml`: a aparência, com a versão do formato do arquivo. */
export const appearanceFileSchema = appearanceSchema.extend({ version: z.literal(1) });

/**
 * Um pacote de ícones da pasta do usuário (`~/.verbo-ade/icons/<id>.svg`): o id é o nome do arquivo e
 * o texto é o do SVG, que o renderer só desenha pelo que reconhece.
 */
export const iconPackSchema = z.strictObject({ id: slugSchema, source: z.string() });

const choiceSchema = z.string().trim().min(1).max(100);

/**
 * As últimas escolhas da caixa de mensagem de um chat novo: o modelo (e com ele o harness), o
 * esforço, a conta e as aprovações de cada harness, cada uma na chave do runtime que o descritor dele
 * diz (`permissionMode`, `approvalPolicy`…). O que faltar (ou não servir mais) cai no padrão.
 */
export const composerSchema = z
  .object({
    model: choiceSchema.optional(),
    effort: choiceSchema.optional(),
    account: slugSchema.optional(),
  })
  .catchall(choiceSchema.optional());

/**
 * `~/.verbo-ade/config/composer.yaml`: as escolhas da caixa de mensagem, menos a conta (que é de cada
 * máquina e mora na pasta privada), com a versão do formato do arquivo.
 */
export const composerFileSchema = composerSchema.omit({ account: true }).extend({
  version: z.literal(1),
  account: z.never('A conta fica na pasta privada, não em config.').optional(),
});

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
export type IconPackFile = z.infer<typeof iconPackSchema>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const appearanceFileStored = storedFile(appearanceFileSchema, 1, {});
export const composerFileStored = storedFile(composerFileSchema, 1, {});
export const accountFileStored = storedFile(accountFileSchema, 1, {});
