import type { ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { OptionsComponent } from './options.component';
import { PickerComponent } from './picker.component';

/** O item único do seletor quando nenhum provedor tem conta: levar às conexões. */
const CONNECT = 'connect';

/**
 * O modelo do agente novo, num seletor com a marca dos provedores com conta conectada à esquerda e
 * os modelos do aberto à direita (sem nenhuma conta, um item só, que leva às conexões), e o esforço, entre os que esse modelo aceita: duas linhas de Card.
 */
export function ModelComponent({
  editor,
  onConnect,
}: {
  readonly editor: DraftEditor;
  /** Leva às conexões das configurações, para conectar um provedor. */
  readonly onConnect: () => void;
}): ReactElement {
  const text = useText();
  const { draft, models, efforts } = editor;
  return (
    <>
      <SettingRow description={text.modelHint} title={text.model}>
        {models.length === 0 && (
          <Dropdown
            items={[
              {
                id: CONNECT,
                content: (
                  <Stack direction="row" gap="small">
                    <Icon name="connections" size="small" tone="accent" />
                    <Text inline>{text.connectProvider}</Text>
                  </Stack>
                ),
              },
            ]}
            label={text.model}
            onChoose={onConnect}
            selected=""
            value={
              <Text inline tone="faint">
                {text.noConnection}
              </Text>
            }
          />
        )}
        {models.length > 0 && <PickerComponent editor={editor} />}
      </SettingRow>
      <SettingRow description={text.effortHint} title={text.effort}>
        <OptionsComponent
          label={text.effort}
          names={text.efforts}
          onChoose={editor.chooseEffort}
          options={efforts}
          selected={draft.effort}
        />
      </SettingRow>
    </>
  );
}
