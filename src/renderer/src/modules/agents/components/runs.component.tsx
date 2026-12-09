import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { OptionsComponent } from './options.component';
import { PickerComponent } from './picker.component';

/**
 * Como o agente roda, na linha de baixo da caixa do prompt, como na de um chat: o modelo, o esforço e
 * cada escolha de permissão do harness. Sem nenhuma conta conectada, o caminho até elas.
 */
export function RunsComponent({
  editor,
  onConnect,
}: {
  readonly editor: DraftEditor;
  /** Leva às conexões das configurações, para conectar um provedor. */
  readonly onConnect: () => void;
}): ReactElement {
  const text = useText();
  const { permissions, harness } = editor;
  if (editor.models.length === 0)
    return (
      <Button icon="connections" onPress={onConnect} variant="quiet">
        {text.connectProvider}
      </Button>
    );
  return (
    <>
      <PickerComponent editor={editor} variant="chip" />
      {editor.efforts.length > 0 && (
        <OptionsComponent
          heading={{ title: text.effort, hint: text.effortHint }}
          label={text.effort}
          names={text.efforts}
          onChoose={editor.chooseEffort}
          options={editor.efforts}
          selected={editor.draft.effort}
          variant="chip"
        />
      )}
      {(harness?.settings ?? []).map((setting) => {
        const named = text.permission[setting.key] ?? { title: setting.key, hint: '' };
        return (
          <OptionsComponent
            heading={named}
            key={setting.key}
            label={named.title}
            names={text.permissionOptions}
            onChoose={(id) => permissions.choose(setting, id)}
            options={setting.options}
            selected={permissions.valueOf(setting)}
            variant="chip"
          />
        );
      })}
    </>
  );
}
