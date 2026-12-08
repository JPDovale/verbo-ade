import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import {
  appearanceSchema,
  backdropSchema,
  composerSchema,
  findingSchema,
  fontSchema,
  glassSchema,
  languageSchema,
  wallpaperSchema,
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
  /** Troca o vidro das janelas (a transparência e o desfoque) e o guarda em `config/appearance.yaml`. */
  glass: { input: z.strictObject({ glass: glassSchema }), output: appearanceSchema },
  /** Troca o fundo atrás das janelas (e o guarda em `config/appearance.yaml`). */
  backdrop: { input: z.strictObject({ backdrop: backdropSchema }), output: appearanceSchema },
  /** A imagem de fundo guardada em `config/` (sem nenhuma, `null`). */
  wallpaper: { input: z.strictObject({}), output: wallpaperSchema.nullable() },
  /** Guarda a imagem de fundo em `config/` (no lugar da que houver) e a põe atrás das janelas. */
  pickWallpaper: {
    input: z.strictObject({ wallpaper: wallpaperSchema }),
    output: appearanceSchema,
  },
  /** As últimas escolhas da caixa de mensagem (`config/composer.yaml` e a conta, na pasta privada). */
  composer: { input: z.strictObject({}), output: composerSchema },
  /** Guarda as escolhas da caixa de mensagem, inteiras, para o próximo chat. */
  remember: { input: z.strictObject({ composer: composerSchema }), output: composerSchema },
});
