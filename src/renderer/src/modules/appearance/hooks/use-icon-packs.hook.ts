import { useEffect, useState } from 'react';
import constelacao from '../../../assets/pack-constelacao.svg?raw';
import eclipse from '../../../assets/pack-eclipse.svg?raw';
import estrela from '../../../assets/pack-estrela.svg?raw';
import neon from '../../../assets/pack-neon.svg?raw';
import pixel from '../../../assets/pack-pixel.svg?raw';
import planeta from '../../../assets/pack-planeta.svg?raw';
import terminal from '../../../assets/pack-terminal.svg?raw';
import type { IconPackFile } from '../../../../../shared/schemas/settings.schema';

/** Um pacote de ícones à escolha. */
export interface IconPackOption {
  readonly id: string;
  /** O nome que o pacote se dá (`data-name`); sem ele, o id. */
  readonly name: string;
  readonly source: string;
}

/** Os pacotes que vêm no app, o padrão primeiro. */
const BUILT_IN: readonly IconPackOption[] = [
  { id: 'eclipse', name: 'Eclipse', source: eclipse },
  { id: 'estrela', name: 'Estrela', source: estrela },
  { id: 'constelacao', name: 'Constelação', source: constelacao },
  { id: 'neon', name: 'Neon', source: neon },
  { id: 'pixel', name: 'Pixel', source: pixel },
  { id: 'planeta', name: 'Planeta', source: planeta },
  { id: 'terminal', name: 'Terminal', source: terminal },
];

/** O pacote de um arquivo do usuário; um que não é SVG fica de fora. */
function optionOf({ id, source }: IconPackFile): IconPackOption[] {
  const root = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg') return [];
  return [{ id, name: root.getAttribute('data-name')?.trim() || id, source }];
}

/** Os embutidos e, depois, os do usuário (um com o id de um embutido não toma o lugar dele). */
function optionsOf(files: readonly IconPackFile[]): readonly IconPackOption[] {
  const own = files.filter((file) => BUILT_IN.every((pack) => pack.id !== file.id));
  return [...BUILT_IN, ...own.flatMap(optionOf)];
}

/** Os pacotes de ícones: os do app e os de `~/.verbo-ade/icons/`, lidos ao abrir. */
export function useIconPacks(): readonly IconPackOption[] {
  const [packs, setPacks] = useState<readonly IconPackOption[]>(BUILT_IN);
  useEffect(() => {
    void window.verbo.settings.packs({}).then((result) => {
      if (result.ok) setPacks(optionsOf(result.value.packs));
    });
  }, []);
  return packs;
}
