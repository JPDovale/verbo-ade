import type { ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Switch } from '../../../design-system/primitives/switch.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useFocusMode } from '../hooks/use-focus-mode.hook';

/** A troca do modo foco, numa linha das Configurações: o título, a explicação e o interruptor. */
export function FocusModeComponent(): ReactElement {
  const text = useText();
  const { on, choose } = useFocusMode();
  return (
    <SettingRow description={text.focusModeHint} title={text.focusMode}>
      <Switch label={text.focusMode} on={on} onChange={choose} />
    </SettingRow>
  );
}
