import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { RuntimeEditor } from '../hooks/use-runtime.hook';

/** O que o seletor usa: serve ao rascunho de um agente e ao começo de um chat. */
type Choices = Pick<
  RuntimeEditor,
  'draft' | 'models' | 'efforts' | 'chooseModel' | 'chooseEffort' | 'permissions'
>;

type Permissions = RuntimeEditor['permissions'];
type Choice = keyof Permissions['options'];

/** As escolhas de cada provedor, na ordem em que aparecem. */
const CHOICES: Readonly<Record<'claude-code' | 'codex', readonly Choice[]>> = {
  'claude-code': ['permissionMode'],
  codex: ['approvalPolicy', 'sandbox', 'network', 'webSearch'],
};

/** Um Dropdown de opções com os nomes dos textos. */
function Options({
  label,
  names,
  options,
  selected,
  onChoose,
}: {
  readonly label: string;
  /** O nome de cada opção, nos textos. */
  readonly names: Readonly<Record<string, string>>;
  readonly options: readonly string[];
  readonly selected: string;
  readonly onChoose: (id: string) => void;
}): ReactElement {
  const name = (id: string): string => names[id] ?? id;
  return (
    <Dropdown
      items={options.map((id) => ({ id, content: <Text inline>{name(id)}</Text> }))}
      label={label}
      onChoose={onChoose}
      selected={selected}
      value={<Text inline>{name(selected)}</Text>}
    />
  );
}

/**
 * As permissões do agente novo, na forma do provedor do modelo escolhido: no Claude Code, o modo de
 * permissão e a regra de cada ferramenta; no Codex, as aprovações, a sandbox, a rede e a busca na web.
 */
export function PermissionsComponent({ editor }: { readonly editor: Choices }): ReactElement {
  const text = useText();
  const permissions = editor.permissions;
  const provider =
    editor.models.find((model) => model.id === editor.draft.model)?.provider ?? 'claude-code';
  return (
    <>
      <Field title={text.permissions}>
        <Card>
          {CHOICES[provider].map((choice) => (
            <SettingRow
              description={text.permission[choice].hint}
              key={choice}
              title={text.permission[choice].title}
            >
              <Options
                label={text.permission[choice].title}
                names={text.permissionOptions}
                onChoose={(id) => permissions.choose(choice, id)}
                options={permissions.options[choice]}
                selected={permissions.choices[choice]}
              />
            </SettingRow>
          ))}
        </Card>
      </Field>
      {provider === 'claude-code' && (
        <Field title={text.tools}>
          <Card>
            {permissions.tools.map((tool) => (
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
