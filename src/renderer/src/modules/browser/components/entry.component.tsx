import type { ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { useWording } from '../hooks/use-wording.hook';

export interface EntryProps {
  /** A janela do navegador está aberta. */
  readonly active: boolean;
  readonly onOpen: () => void;
}

/** O navegador embutido na barra de atividades: abre a janela dele, destacado enquanto aberta. */
export function EntryComponent({ active, onOpen }: EntryProps): ReactElement {
  const wording = useWording();
  return (
    <IconButton
      active={active}
      icon="browser"
      label={wording.browser}
      onPress={onOpen}
      shape="rail"
    />
  );
}
