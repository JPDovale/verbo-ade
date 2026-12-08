import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { OptionsComponent } from './options.component';
import { PickerComponent, type Accounts } from './picker.component';

/**
 * Como o agente roda, na linha de baixo da caixa do prompt, como na de um chat: o modelo com a conta
 * (num projeto, cada conta numa entrada do seletor), o esforço, cada escolha de permissão do harness
 * e o botão que abre a regra de cada ferramenta. Sem nenhuma conta conectada, o caminho até elas.
 */
export function RunsComponent({
  editor,
  accounts,
  onConnect,
  onRules,
}: {
  readonly editor: DraftEditor;
  readonly accounts: Accounts | undefined;
  /** Leva às conexões das configurações, para conectar um provedor. */
  readonly onConnect: () => void;
  /** Abre (ou fecha) a regra de cada ferramenta, acima da caixa. */
  readonly onRules: () => void;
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
      <PickerComponent accounts={accounts} editor={editor} variant="chip" />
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
      {(harness?.rules?.tools.length ?? 0) > 0 && (
        <Button onPress={onRules} variant="quiet">
          {text.tools}
        </Button>
      )}
    </>
  );
}
