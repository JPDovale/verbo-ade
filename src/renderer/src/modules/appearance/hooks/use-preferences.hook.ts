import { useEffect, useLayoutEffect, useState } from 'react';
import {
  appearanceSchema,
  type Appearance,
  type Backdrop,
  type Glass,
  type Language,
  type Wallpaper,
} from '../../../../../shared/schemas/settings.schema';

/** O tema de quem nunca escolheu um (o mesmo que os tokens trazem por padrão). */
const DEFAULT_THEME = 'verbo-dark';

/** O idioma de quem nunca escolheu um. */
const DEFAULT_LANGUAGE: Language = 'en';

/** O vidro de quem nunca escolheu um: o Liquid Glass, as janelas deixando o fundo passar, desfocado. */
const DEFAULT_GLASS: Glass = { transparency: 55, blur: 60 };

/** O fundo de quem nunca escolheu um: a imagem de caracteres, para o vidro ter o que mostrar. */
const DEFAULT_BACKDROP: Backdrop = 'ascii';

/** O desfoque mais forte (o 100 da escolha), em pixels. */
const MAX_BLUR = 40;

/** Onde fica guardada, neste aparelho, a última aparência que o servidor mandou (ou a escolhida). */
const KEY = 'verbo-ade.appearance';

export interface PreferencesState {
  /** O id do tema em uso. */
  readonly theme: string;
  /** A família da fonte escolhida; sem ela, a padrão. */
  readonly font: string | undefined;
  readonly language: Language;
  /** O vidro das janelas: o quanto o fundo aparece através delas e o quanto chega desfocado. */
  readonly glass: Glass;
  /** O que fica no fundo do app, atrás das janelas. */
  readonly backdrop: Backdrop;
  /** A imagem de fundo pronta para mostrar (um data URL), quando o fundo é a imagem e ela existe. */
  readonly wallpaper: string | undefined;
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
  /** Mostra um vidro sem guardá-lo (enquanto a pessoa arrasta o controle). */
  readonly previewGlass: (glass: Glass) => void;
  /** Mostra o vidro e o guarda. */
  readonly chooseGlass: (glass: Glass) => void;
  readonly chooseBackdrop: (backdrop: Backdrop) => void;
  /** Guarda a imagem de fundo e a põe atrás das janelas. */
  readonly pickWallpaper: (wallpaper: Wallpaper) => void;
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
 * As variáveis do vidro (as utilities `glass` e `glass-veil`, nos tokens): o quanto a cor da janela
 * cobre o fundo (`--glass-opacity`), o desfoque e, só com o vidro ligado, a saturação do que passa e
 * o fio de luz da borda; e o véu (o rodapé que fica sobre o conteúdo), sem cor com o vidro ligado e
 * sempre desfocando um pouco. Opaca (transparência 0), a janela é a de sempre e nada desfoca.
 */
function glassVariables({ transparency, blur }: Glass): Readonly<Record<string, string>> {
  const on = transparency > 0;
  const pixels = Math.round((blur / 100) * MAX_BLUR);
  return {
    '--glass-opacity': String((100 - transparency) / 100),
    '--glass-blur': on ? `${pixels}px` : '0px',
    '--glass-saturation': on ? `${100 + Math.round(transparency * 1.2)}%` : '100%',
    '--glass-rim': on ? String(Math.round(4 + transparency * 0.14) / 100) : '0',
    '--glass-solid': on ? '0' : '1',
    '--glass-veil': on ? `${Math.max(12, pixels)}px` : '0px',
  };
}

/**
 * Põe a aparência na página inteira: o tema no `data-theme` do <html>, o idioma no `lang` (de onde o
 * useText o lê), a fonte na variável `--font-app`, que o corpo usa antes da fonte padrão, e o vidro
 * nas variáveis dele.
 */
function applyToPage(appearance: Appearance): void {
  const root = document.documentElement;
  root.dataset['theme'] = appearance.theme ?? DEFAULT_THEME;
  root.lang = appearance.language ?? DEFAULT_LANGUAGE;
  const { font } = appearance;
  if (font === undefined) root.style.removeProperty('--font-app');
  else root.style.setProperty('--font-app', `"${font.replaceAll('"', '')}", sans-serif`);
  Object.entries(glassVariables(appearance.glass ?? DEFAULT_GLASS)).forEach(([name, value]) =>
    root.style.setProperty(name, value),
  );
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
  const [wallpaper, setWallpaper] = useState<string | undefined>();
  const showsImage = appearance.backdrop === 'image';
  useEffect(() => {
    if (!showsImage) return;
    void window.verbo.settings.wallpaper({}).then((result) => {
      const image = result.ok ? result.value : null;
      setWallpaper(image ? `data:${image.mediaType};base64,${image.data}` : undefined);
    });
  }, [showsImage]);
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
    glass: appearance.glass ?? DEFAULT_GLASS,
    backdrop: appearance.backdrop ?? DEFAULT_BACKDROP,
    wallpaper: showsImage ? wallpaper : undefined,
    settled: held.from !== 'nowhere',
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
    previewGlass: (next) => choose((now) => ({ ...now, glass: next })),
    chooseGlass: (next) => {
      choose((now) => ({ ...now, glass: next }));
      void window.verbo.settings.glass({ glass: next });
    },
    chooseBackdrop: (next) => {
      choose((now) => ({ ...now, backdrop: next }));
      void window.verbo.settings.backdrop({ backdrop: next });
    },
    pickWallpaper: (next) => {
      void window.verbo.settings.pickWallpaper({ wallpaper: next }).then((result) => {
        if (!result.ok) return;
        setHeld({ appearance: result.value, from: 'server' });
        // A imagem nova entra já, mesmo que o fundo já fosse uma imagem (e não fosse relido).
        setWallpaper(`data:${next.mediaType};base64,${next.data}`);
      });
    },
  };
}
