import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A regra de cada ferramenta do harness, nas configurações do agente: o nome e, ao lado, as três
 * escolhas (seguir o modo, sempre liberada, bloqueada), em quantas colunas couberem. Sem ferramentas
 * no harness, nada.
 */
export function RulesComponent({ editor }: { readonly editor: DraftEditor }): ReactElement | null {
  const text = useText();
  const wording = useWording();
  const { harness, permissions } = editor;
  const tools = harness?.rules?.tools ?? [];
  if (tools.length === 0) return null;
  return (
    <Field title={text.tools}>
      <Grid fluid wide>
        {tools.map((tool) => (
          <Stack direction="row" gap="small" key={tool}>
            <Text inline mono size="small">
              {tool}
            </Text>
            <Spacer />
            <Segmented
              label={tool}
              onChoose={(id) => permissions.chooseRule(tool, id)}
              options={permissions.rules.map((id) => ({ id, name: wording.rulesShort[id] }))}
              selected={permissions.ruleOf(tool)}
            />
          </Stack>
        ))}
      </Grid>
    </Field>
  );
}
