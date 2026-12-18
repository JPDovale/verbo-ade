import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Switch } from '../../../design-system/primitives/switch.primitive';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A opção de o agente pedir à pessoa a aprovação de itens também quando roda como tarefa delegada
 * num projeto: o título, o interruptor com o que ele liga e a explicação.
 */
export function ApprovalComponent({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const wording = useWording();
  return (
    <Field title={wording.approval}>
      <Card>
        <SettingRow description={wording.approvalHint} title={wording.approvalLabel}>
          <Switch
            label={wording.approvalLabel}
            on={editor.draft.requestApproval}
            onChange={(requestApproval) => editor.change({ requestApproval })}
          />
        </SettingRow>
      </Card>
    </Field>
  );
}
