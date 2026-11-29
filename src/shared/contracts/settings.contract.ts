import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import {
  appearanceSchema,
  composerSchema,
  findingSchema,
  fontSchema,
  iconPackSchema,
  languageSchema,
} from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

/** As pastas do usuário: a de configuração (`~/.verbo-ade`) e a privada. */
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
  /** Troca o pacote de ícones (`null` volta ao padrão) e o guarda em `config/appearance.yaml`. */
  icons: { input: z.strictObject({ icons: slugSchema.nullable() }), output: appearanceSchema },
  /** Os pacotes de ícones da pasta `icons/`, em ordem de nome. */
  packs: {
    input: z.strictObject({}),
    output: z.strictObject({ packs: z.array(iconPackSchema) }),
  },
  /** As últimas escolhas da caixa de mensagem (`config/composer.yaml` e a conta, na pasta privada). */
  composer: { input: z.strictObject({}), output: composerSchema },
  /** Guarda as escolhas da caixa de mensagem, inteiras, para o próximo chat. */
  remember: { input: z.strictObject({ composer: composerSchema }), output: composerSchema },
});
