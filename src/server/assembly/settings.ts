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
import { FontService } from '../modules/settings/services/font.service';
import { IconsService } from '../modules/settings/services/icons.service';
import { LanguageService } from '../modules/settings/services/language.service';
import { PacksService } from '../modules/settings/services/packs.service';
import { RememberService } from '../modules/settings/services/remember.service';
import { ThemeService } from '../modules/settings/services/theme.service';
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
  return {
    handlers: [
      new ValidateHandler(new ValidateService(layout, definitions, registry, bindings)),
      new AppearanceHandler(new AppearanceService(layout)),
      new ThemeHandler(new ThemeService(layout)),
      new IconsHandler(new IconsService(layout)),
      new PacksHandler(new PacksService(layout)),
      new FontHandler(new FontService(layout)),
      new LanguageHandler(new LanguageService(layout)),
      new ComposerHandler(new ComposerService(composer)),
      new RememberHandler(new RememberService(composer, runtimes)),
    ],
    jobs: [],
    exports: null,
  };
}
