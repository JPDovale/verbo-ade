import type { ReactElement } from 'react';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';

type Model = DraftEditor['models'][number];

/** Os provedores, na ordem da barra do seletor: a marca e o nome de cada um. */
const PROVIDERS = [
  { id: 'claude-code', name: 'Claude Code' },
  { id: 'codex', name: 'Codex' },
] as const;

/** O item único do seletor quando nenhum provedor tem conta: levar às conexões. */
const CONNECT = 'connect';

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
  const chosen = models.find((model) => model.id === draft.model);
  const providers = PROVIDERS.filter((provider) =>
    models.some((model) => model.provider === provider.id),
  );
  return (
    <>
      <SettingRow description={text.modelHint} title={text.model}>
        {providers.length === 0 && (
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
        {providers.length > 0 && (
          <Dropdown
            groups={providers.map((provider) => ({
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
        )}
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
