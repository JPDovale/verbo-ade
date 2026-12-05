import { AppearanceHandler } from '../modules/settings/handlers/appearance.handler';
import { ComposerHandler } from '../modules/settings/handlers/composer.handler';
import { FontHandler } from '../modules/settings/handlers/font.handler';
import { IconsHandler } from '../modules/settings/handlers/icons.handler';
import { LanguageHandler } from '../modules/settings/handlers/language.handler';
import { PacksHandler } from '../modules/settings/handlers/packs.handler';
import { RememberHandler } from '../modules/settings/handlers/remember.handler';
import { ThemeHandler } from '../modules/settings/handlers/theme.handler';
import { ValidateHandler } from '../modules/settings/handlers/validate.handler';
import { ComposerRepository } from '../modules/settings/repositories/composer.repository';
import { LayoutRepository } from '../modules/settings/repositories/layout.repository';
import { AppearanceService } from '../modules/settings/services/appearance.service';
import { ComposerService } from '../modules/settings/services/composer.service';
import { PacksService } from '../modules/settings/services/packs.service';
import { RememberService } from '../modules/settings/services/remember.service';
import { ValidateService } from '../modules/settings/services/validate.service';
import type { Agents } from './agents';
import type { Assembled, Base } from './base';
import type { Connections } from './connections';

/**
 * As configurações da interface: a disposição e a aparência (na pasta de configuração) e o que o
 * compositor lembra de cada conversa. Não expõe nada.
 */
export function settings(
  base: Base,
  { definitions }: Agents,
  { registry, bindings, runtimes }: Connections,
): Assembled<null> {
  const layout = new LayoutRepository(base.configFiles);
  const composer = new ComposerRepository(base.configFiles, base.documents);
  const appearance = new AppearanceService(layout);
  return {
    handlers: [
      new ValidateHandler(new ValidateService(layout, definitions, registry, bindings)),
      new AppearanceHandler(appearance),
      new ThemeHandler(appearance),
      new IconsHandler(appearance),
      new PacksHandler(new PacksService(layout)),
      new FontHandler(appearance),
      new LanguageHandler(appearance),
      new ComposerHandler(new ComposerService(composer)),
      new RememberHandler(new RememberService(composer, runtimes)),
    ],
    jobs: [],
    exports: null,
  };
}
