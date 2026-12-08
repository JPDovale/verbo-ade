import { AppearanceHandler } from '../modules/settings/handlers/appearance.handler';
import { BackdropHandler } from '../modules/settings/handlers/backdrop.handler';
import { ComposerHandler } from '../modules/settings/handlers/composer.handler';
import { FontHandler } from '../modules/settings/handlers/font.handler';
import { GlassHandler } from '../modules/settings/handlers/glass.handler';
import { LanguageHandler } from '../modules/settings/handlers/language.handler';
import { PickWallpaperHandler } from '../modules/settings/handlers/pick-wallpaper.handler';
import { RememberHandler } from '../modules/settings/handlers/remember.handler';
import { ThemeHandler } from '../modules/settings/handlers/theme.handler';
import { ValidateHandler } from '../modules/settings/handlers/validate.handler';
import { WallpaperHandler } from '../modules/settings/handlers/wallpaper.handler';
import { ComposerRepository } from '../modules/settings/repositories/composer.repository';
import { LayoutRepository } from '../modules/settings/repositories/layout.repository';
import { AppearanceService } from '../modules/settings/services/appearance.service';
import { ComposerService } from '../modules/settings/services/composer.service';
import { PickWallpaperService } from '../modules/settings/services/pick-wallpaper.service';
import { RememberService } from '../modules/settings/services/remember.service';
import { ValidateService } from '../modules/settings/services/validate.service';
import { WallpaperService } from '../modules/settings/services/wallpaper.service';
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
      new FontHandler(appearance),
      new LanguageHandler(appearance),
      new GlassHandler(appearance),
      new BackdropHandler(appearance),
      new WallpaperHandler(new WallpaperService(layout)),
      new PickWallpaperHandler(new PickWallpaperService(layout, appearance)),
      new ComposerHandler(new ComposerService(composer)),
      new RememberHandler(new RememberService(composer, runtimes)),
    ],
    jobs: [],
    exports: null,
  };
}
