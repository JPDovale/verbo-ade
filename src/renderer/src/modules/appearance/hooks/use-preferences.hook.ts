import { useEffect, useState } from 'react';
import type { Appearance, Language } from '../../../../../shared/schemas/settings.schema';

/** O tema de quem nunca escolheu um (o mesmo que os tokens trazem por padrão). */
const DEFAULT_THEME = 'verbo-dark';

/** O pacote de ícones de quem nunca escolheu um. */
const DEFAULT_ICONS = 'eclipse';

/** O idioma de quem nunca escolheu um. */
const DEFAULT_LANGUAGE: Language = 'en';

export interface PreferencesState {
  /** O id do tema em uso. */
  readonly theme: string;
  /** A família da fonte escolhida; sem ela, a padrão. */
  readonly font: string | undefined;
  readonly language: Language;
  /** O id do pacote de ícones em uso. */
  readonly icons: string;
  /** Cada troca vale na hora e fica guardada em `~/.verbo-ade/config/appearance.yaml`. */
  readonly chooseTheme: (theme: string) => void;
  /** `null` volta à fonte padrão. */
  readonly chooseFont: (font: string | null) => void;
  readonly chooseLanguage: (language: Language) => void;
  readonly chooseIcons: (icons: string) => void;
}

/** A aparência com a fonte dada, ou sem fonte (a padrão) quando ela é `null`. */
function withFont(appearance: Appearance, font: string | null): Appearance {
  const { font: _previous, ...rest } = appearance;
  return font === null ? rest : { ...rest, font };
}

/**
 * A aparência do app: a guardada em `~/.verbo-ade/config/appearance.yaml`, aplicada à página inteira. O tema vai no
 * `data-theme` do <html>, o idioma no `lang` (de onde o useText o lê) e a fonte na variável
 * `--font-app`, que o corpo usa antes da fonte padrão.
 */
export function usePreferences(): PreferencesState {
  const [appearance, setAppearance] = useState<Appearance>({});
  useEffect(() => {
    void window.verbo.settings.appearance({}).then((result) => {
      if (result.ok) setAppearance(result.value);
    });
  }, []);
  const theme = appearance.theme ?? DEFAULT_THEME;
  const language = appearance.language ?? DEFAULT_LANGUAGE;
  const { font } = appearance;
  useEffect(() => {
    document.documentElement.dataset['theme'] = theme;
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    const root = document.documentElement.style;
    if (font === undefined) root.removeProperty('--font-app');
    else root.setProperty('--font-app', `"${font.replaceAll('"', '')}", sans-serif`);
  }, [font]);
  return {
    theme,
    font,
    language,
    icons: appearance.icons ?? DEFAULT_ICONS,
    chooseIcons: (next) => {
      setAppearance((now) => ({ ...now, icons: next }));
      void window.verbo.settings.icons({ icons: next });
    },
    chooseTheme: (next) => {
      setAppearance((now) => ({ ...now, theme: next }));
      void window.verbo.settings.theme({ theme: next });
    },
    chooseFont: (next) => {
      setAppearance((now) => withFont(now, next));
      void window.verbo.settings.font({ font: next });
    },
    chooseLanguage: (next) => {
      setAppearance((now) => ({ ...now, language: next }));
      void window.verbo.settings.language({ language: next });
    },
  };
}
