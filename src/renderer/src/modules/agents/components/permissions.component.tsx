import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { OptionsComponent as Options } from './options.component';

/**
 * As permissões do agente novo, na forma do harness do modelo escolhido: cada escolha que ele
 * declara (o modo de permissão, as aprovações, a sandbox…) e, se ele deixa, a regra de cada
 * ferramenta.
 */
export function PermissionsComponent({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const text = useText();
  const { permissions, harness } = editor;
  const tools = harness?.rules?.tools ?? [];
  return (
    <>
      <Field title={text.permissions}>
        <Card>
          {(harness?.settings ?? []).map((setting) => {
            const named = text.permission[setting.key] ?? { title: setting.key, hint: '' };
            return (
              <SettingRow description={named.hint} key={setting.key} title={named.title}>
                <Options
                  label={named.title}
                  names={text.permissionOptions}
                  onChoose={(id) => permissions.choose(setting, id)}
                  options={setting.options}
                  selected={permissions.valueOf(setting)}
                />
              </SettingRow>
            );
          })}
        </Card>
      </Field>
      {tools.length > 0 && (
        <Field title={text.tools}>
          <Card>
            {tools.map((tool) => (
              <SettingRow description={text.toolHints[tool] ?? ''} key={tool} title={tool}>
                <Options
                  label={tool}
                  names={text.rules}
                  onChoose={(id) => permissions.chooseRule(tool, id)}
                  options={permissions.rules}
                  selected={permissions.ruleOf(tool)}
                />
              </SettingRow>
            ))}
          </Card>
        </Field>
      )}
    </>
  );
}
