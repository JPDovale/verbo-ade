import type { ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { RuntimeEditor } from '../hooks/use-runtime.hook';

/** O que o seletor usa: serve ao rascunho de um agente e ao começo de um chat. */
type Choices = Pick<
  RuntimeEditor,
  'draft' | 'models' | 'efforts' | 'chooseModel' | 'chooseEffort' | 'permissions'
>;

type Model = RuntimeEditor['models'][number];

/** Os provedores, na ordem da barra do seletor: a marca e o nome de cada um. */
const PROVIDERS = [
  { id: 'claude-code', name: 'Claude Code' },
  { id: 'codex', name: 'Codex' },
] as const;

/** Um modelo numa linha: a marca do harness que o roda e o nome. */
function ModelName({ model }: { readonly model: Model }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Brand name={model.provider} size="small" />
      <Text inline>{model.name}</Text>
    </Stack>
  );
}

/**
 * O modelo do agente novo, num seletor com a marca dos provedores à esquerda e os modelos do aberto
 * à direita, e o esforço, entre os que esse modelo aceita: duas linhas de Card.
 */
export function ModelComponent({ editor }: { readonly editor: Choices }): ReactElement {
  const text = useText();
  const { draft, models, efforts } = editor;
  const chosen = models.find((model) => model.id === draft.model);
  return (
    <>
      <SettingRow description={text.modelHint} title={text.model}>
        <Dropdown
          groups={PROVIDERS.map((provider) => ({
            id: provider.id,
            label: provider.name,
            content: <Brand name={provider.id} />,
            items: models
              .filter((model) => model.provider === provider.id)
              .map((model) => ({ id: model.id, content: <Text inline>{model.name}</Text> })),
          }))}
          label={text.model}
          onChoose={editor.chooseModel}
          selected={draft.model}
          value={chosen && <ModelName model={chosen} />}
        />
      </SettingRow>
      <SettingRow description={text.effortHint} title={text.effort}>
        <Dropdown
          items={efforts.map((effort) => ({
            id: effort,
            content: <Text inline>{text.efforts[effort]}</Text>,
          }))}
          label={text.effort}
          onChoose={editor.chooseEffort}
          selected={draft.effort}
          value={<Text inline>{text.efforts[draft.effort]}</Text>}
        />
      </SettingRow>
    </>
  );
}
