import type { ReactElement } from 'react';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Swatch } from '../../../design-system/primitives/swatch.primitive';

/** Os temas do app (as cores de cada um estão em tokens.css), dos escuros aos claros. */
const THEMES = [
  { id: 'github-dark', name: 'GitHub Dark' },
  { id: 'dark-modern', name: 'Dark Modern' },
  { id: 'one-dark', name: 'One Dark' },
  { id: 'dracula', name: 'Dracula' },
  { id: 'monokai', name: 'Monokai' },
  { id: 'solarized-dark', name: 'Solarized Dark' },
  { id: 'nord', name: 'Nord' },
  { id: 'gruvbox-dark', name: 'Gruvbox Dark' },
  { id: 'tokyo-night', name: 'Tokyo Night' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha' },
  { id: 'rose-pine', name: 'Rosé Pine' },
  { id: 'kanagawa', name: 'Kanagawa' },
  { id: 'everforest', name: 'Everforest' },
  { id: 'night-owl', name: 'Night Owl' },
  { id: 'palenight', name: 'Palenight' },
  { id: 'ayu-dark', name: 'Ayu Dark' },
  { id: 'tomorrow-night', name: 'Tomorrow Night' },
  { id: 'cobalt2', name: 'Cobalt2' },
  { id: 'synthwave', name: "Synthwave '84" },
  { id: 'horizon', name: 'Horizon' },
  { id: 'github-light', name: 'GitHub Light' },
  { id: 'light-modern', name: 'Light Modern' },
  { id: 'solarized-light', name: 'Solarized Light' },
  { id: 'gruvbox-light', name: 'Gruvbox Light' },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte' },
  { id: 'ayu-light', name: 'Ayu Light' },
] as const;

export interface ThemesProps {
  readonly theme: string;
  readonly onChoose: (theme: string) => void;
}

/** A escolha do tema: uma amostra de cada, a do tema em uso marcada. */
export function ThemesComponent({ theme, onChoose }: ThemesProps): ReactElement {
  return (
    <Grid>
      {THEMES.map((item) => (
        <Swatch
          key={item.id}
          name={item.name}
          onPress={() => onChoose(item.id)}
          selected={item.id === theme}
          theme={item.id}
        />
      ))}
    </Grid>
  );
}
