import { useEffect, useState } from 'react';

/** O tema de quem nunca escolheu um (o mesmo que os tokens trazem por padrão). */
const DEFAULT_THEME = 'github-dark';

export interface Theme {
  /** O id do tema em uso. */
  readonly theme: string;
  /** Troca o tema (na hora) e o guarda em `imago.yaml`. */
  readonly choose: (theme: string) => void;
}

/** O tema do app: o guardado em `imago.yaml`, aplicado à página inteira (`data-theme` no <html>). */
export function useTheme(): Theme {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  useEffect(() => {
    void window.imago.settings.appearance({}).then((result) => {
      if (result.ok && result.value.theme) setTheme(result.value.theme);
    });
  }, []);
  useEffect(() => {
    document.documentElement.dataset['theme'] = theme;
  }, [theme]);
  return {
    theme,
    choose: (next) => {
      setTheme(next);
      void window.imago.settings.theme({ theme: next });
    },
  };
}
