import type { ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { useWording } from '../hooks/use-wording.hook';

export interface EntryProps {
  /** A página das automações está aberta. */
  readonly active: boolean;
  readonly onOpen: () => void;
}

/** As automações na barra de atividades: abre a página delas, destacada enquanto aberta. */
export function EntryComponent({ active, onOpen }: EntryProps): ReactElement {
  const wording = useWording();
  return (
    <IconButton
      active={active}
      icon="automations"
      label={wording.automations}
      onPress={onOpen}
      shape="rail"
    />
  );
}
