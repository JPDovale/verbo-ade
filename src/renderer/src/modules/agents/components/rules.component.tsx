import type { ReactElement } from 'react';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Surface } from '../../../design-system/primitives/surface.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A regra de cada ferramenta do harness, aberta acima da caixa do prompt: o nome e, ao lado, as três
 * escolhas (seguir o modo, sempre liberada, bloqueada), em quantas colunas couberem.
 */
export function RulesComponent({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const wording = useWording();
  const { harness, permissions } = editor;
  return (
    <Surface>
      <Grid fluid wide>
        {(harness?.rules?.tools ?? []).map((tool) => (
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
    </Surface>
  );
}
