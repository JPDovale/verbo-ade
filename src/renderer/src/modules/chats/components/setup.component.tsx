import type { ReactElement } from 'react';
import { OptionsComponent } from '../../agents/components/options.component';
import { PickerComponent } from '../../agents/components/picker.component';
import type { DraftEditor } from '../../agents/hooks/use-draft.hook';
import { useText } from '../../language/hooks/use-text.hook';
import type { Choices } from '../hooks/use-choices.hook';

type Approval = keyof DraftEditor['permissions']['options'];

/** As aprovações de cada provedor que a caixa mostra. */
const APPROVALS: Readonly<Record<'claude-code' | 'codex', readonly Approval[]>> = {
  'claude-code': ['permissionMode'],
  codex: ['approvalPolicy', 'sandbox'],
};

export interface SetupProps {
  /** Como o chat novo vai rodar: o modelo (e com ele o provedor), o esforço e as aprovações. */
  readonly editor: DraftEditor;
  /** A conta do chat, escolhida junto com o modelo. */
  readonly choices: Choices;
}

/**
 * Os seletores de um chat, na linha de baixo da caixa de mensagem: o modelo com a conta (cada conta
 * numa entrada do seletor, as do mesmo provedor numeradas), o esforço e as aprovações na forma do
 * provedor.
 */
export function SetupComponent({ editor, choices }: SetupProps): ReactElement {
  const text = useText();
  const provider = editor.runtime?.provider ?? 'claude-code';
  const { permissions } = editor;
  return (
    <>
      <PickerComponent accounts={choices} editor={editor} variant="chip" />
      <OptionsComponent
        heading={{ title: text.effort, hint: text.effortHint }}
        label={text.effort}
        names={text.efforts}
        onChoose={editor.chooseEffort}
        options={editor.efforts}
        selected={editor.draft.effort}
        variant="chip"
      />
      {APPROVALS[provider].map((approval) => (
        <OptionsComponent
          heading={text.permission[approval]}
          key={approval}
          label={text.permission[approval].title}
          names={text.permissionOptions}
          onChoose={(id) => permissions.choose(approval, id)}
          options={permissions.options[approval]}
          selected={permissions.choices[approval]}
          variant="chip"
        />
      ))}
    </>
  );
}
