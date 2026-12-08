import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText, type Texts } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';
import { PermissionsComponent } from './permissions.component';
import { PickerComponent } from './picker.component';

/**
 * As permissões numa frase: cada escolha do harness com o valor dela e, das ferramentas, as que
 * fogem do modo (sempre liberadas ou bloqueadas).
 */
function summaryOf(editor: DraftEditor, text: Texts): string {
  const { harness, permissions } = editor;
  const settings = (harness?.settings ?? []).map((setting) => {
    const value = permissions.valueOf(setting);
    const title = text.permission[setting.key]?.title ?? setting.key;
    return `${title}: ${text.permissionOptions[value] ?? value}`;
  });
  const tools = harness?.rules?.tools ?? [];
  const ruled = permissions.rules
    .filter((rule) => rule !== 'ask')
    .map((rule) => ({ rule, tools: tools.filter((tool) => permissions.ruleOf(tool) === rule) }))
    .filter((group) => group.tools.length > 0)
    .map((group) => `${text.rules[group.rule]}: ${group.tools.join(', ')}`);
  return [...settings, ...ruled].join(' · ');
}

/** O modelo, na largura toda; sem nenhuma conta conectada, o caminho até as conexões. */
function Model({
  editor,
  onConnect,
}: {
  readonly editor: DraftEditor;
  readonly onConnect: () => void;
}): ReactElement {
  const text = useText();
  if (editor.models.length > 0) return <PickerComponent editor={editor} variant="wide" />;
  return (
    <Stack direction="row" gap="small">
      <Text inline size="small" tone="faint">
        {text.noConnection}
      </Text>
      <Button icon="connections" onPress={onConnect} variant="secondary">
        {text.connectProvider}
      </Button>
    </Stack>
  );
}

/**
 * Como o agente roda, no topo da coluna do lado: o modelo, o esforço (as opções lado a lado) e as
 * permissões resumidas numa frase, que "Ajustar" abre para escolher uma a uma.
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
  const wording = useWording();
  const [adjusting, setAdjusting] = useState(false);
  const { draft, efforts, harness } = editor;
  return (
    <Field title={wording.howItRuns}>
      <Stack align="stretch" gap="small">
        <Model editor={editor} onConnect={onConnect} />
        {efforts.length > 0 && (
          <Stack direction="row" gap="small">
            <Text inline size="small" tone="muted">
              {text.effort}
            </Text>
            <Segmented
              fill
              label={text.effort}
              onChoose={editor.chooseEffort}
              options={efforts.map((id) => ({ id, name: text.efforts[id] ?? id }))}
              selected={draft.effort}
            />
          </Stack>
        )}
        {harness && (
          <Stack align="start" gap="tiny">
            <Text size="small" tone="muted">
              {`${text.permissions}: ${summaryOf(editor, text)}`}
            </Text>
            <Button onPress={() => setAdjusting(!adjusting)} variant="quiet">
              {adjusting ? wording.lookDone : wording.adjust}
            </Button>
          </Stack>
        )}
        {adjusting && <PermissionsComponent editor={editor} />}
      </Stack>
    </Field>
  );
}
