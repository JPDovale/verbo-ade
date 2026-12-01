import { useEffect, useLayoutEffect, useState } from 'react';
import {
  appearanceSchema,
  type Appearance,
  type Language,
} from '../../../../../shared/schemas/settings.schema';

/** O tema de quem nunca escolheu um (o mesmo que os tokens trazem por padrão). */
const DEFAULT_THEME = 'verbo-dark';

/** O pacote de ícones de quem nunca escolheu um. */
const DEFAULT_ICONS = 'eclipse';

/** O idioma de quem nunca escolheu um. */
const DEFAULT_LANGUAGE: Language = 'en';

/** Onde fica guardada, neste aparelho, a última aparência que o servidor mandou (ou a escolhida). */
const KEY = 'verbo-ade.appearance';

export interface PreferencesState {
  /** O id do tema em uso. */
  readonly theme: string;
  /** A família da fonte escolhida; sem ela, a padrão. */
  readonly font: string | undefined;
  readonly language: Language;
  /** O id do pacote de ícones em uso. */
  readonly icons: string;
  /**
   * A aparência já é a da pessoa: a guardada neste aparelho (desde o primeiro render) ou a que o
   * servidor mandou. Antes disso (a primeira vez neste aparelho), o app não mostra texto nem cor que
   * vá trocar.
   */
  readonly settled: boolean;
  /** Cada troca vale na hora e fica guardada em `~/.verbo-ade/config/appearance.yaml`. */
  readonly chooseTheme: (theme: string) => void;
  /** `null` volta à fonte padrão. */
  readonly chooseFont: (font: string | null) => void;
  readonly chooseLanguage: (language: Language) => void;
  readonly chooseIcons: (icons: string) => void;
}

interface Held {
  readonly appearance: Appearance;
  /**
   * De onde ela veio: do servidor (ou de uma escolha), deste aparelho (a cópia guardada, ou o padrão
   * quando o servidor não respondeu), ou de lugar nenhum ainda.
   */
  readonly from: 'nowhere' | 'device' | 'server';
}

/** A aparência com a fonte dada, ou sem fonte (a padrão) quando ela é `null`. */
function withFont(appearance: Appearance, font: string | null): Appearance {
  const { font: _previous, ...rest } = appearance;
  return font === null ? rest : { ...rest, font };
}

/** A aparência guardada neste aparelho, se há uma e ela ainda serve. */
function remembered(): Appearance | undefined {
  const saved = localStorage.getItem(KEY);
  if (saved === null) return undefined;
  try {
    const parsed = appearanceSchema.safeParse(JSON.parse(saved));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Põe a aparência na página inteira: o tema no `data-theme` do <html>, o idioma no `lang` (de onde o
 * useText o lê) e a fonte na variável `--font-app`, que o corpo usa antes da fonte padrão.
 */
function applyToPage(appearance: Appearance): void {
  const root = document.documentElement;
  root.dataset['theme'] = appearance.theme ?? DEFAULT_THEME;
  root.lang = appearance.language ?? DEFAULT_LANGUAGE;
  const { font } = appearance;
  if (font === undefined) root.style.removeProperty('--font-app');
  else root.style.setProperty('--font-app', `"${font.replaceAll('"', '')}", sans-serif`);
}

/**
 * Começa pela aparência guardada neste aparelho, já na página antes do primeiro render: o tema e o
 * idioma não trocam no meio do carregamento (só a primeira vez, sem nada guardado, espera o servidor).
 */
function boot(): Held {
  const saved = remembered();
  applyToPage(saved ?? {});
  return saved === undefined
    ? { appearance: {}, from: 'nowhere' }
    : { appearance: saved, from: 'device' };
}

/**
 * A aparência do app: a guardada em `~/.verbo-ade/config/appearance.yaml`, aplicada à página inteira.
 * Uma cópia fica neste aparelho, para o próximo carregamento já começar nela; quando o servidor
 * responde, a dele vale (e a cópia acompanha).
 */
export function usePreferences(): PreferencesState {
  const [held, setHeld] = useState<Held>(boot);
  const { appearance } = held;
  useEffect(() => {
    void window.verbo.settings.appearance({}).then((result) => {
      if (result.ok) setHeld({ appearance: result.value, from: 'server' });
      else setHeld((now) => (now.from === 'nowhere' ? { ...now, from: 'device' } : now));
    });
  }, []);
  useLayoutEffect(() => applyToPage(appearance), [appearance]);
  useEffect(() => {
    if (held.from === 'server') localStorage.setItem(KEY, JSON.stringify(appearance));
  }, [held.from, appearance]);
  const choose = (change: (now: Appearance) => Appearance): void =>
    setHeld((now) => ({ appearance: change(now.appearance), from: 'server' }));
  return {
    theme: appearance.theme ?? DEFAULT_THEME,
    font: appearance.font,
    language: appearance.language ?? DEFAULT_LANGUAGE,
    icons: appearance.icons ?? DEFAULT_ICONS,
    settled: held.from !== 'nowhere',
    chooseIcons: (next) => {
      choose((now) => ({ ...now, icons: next }));
      void window.verbo.settings.icons({ icons: next });
    },
    chooseTheme: (next) => {
      choose((now) => ({ ...now, theme: next }));
      void window.verbo.settings.theme({ theme: next });
    },
    chooseFont: (next) => {
      choose((now) => withFont(now, next));
      void window.verbo.settings.font({ font: next });
    },
    chooseLanguage: (next) => {
      choose((now) => ({ ...now, language: next }));
      void window.verbo.settings.language({ language: next });
    },
  };
}
