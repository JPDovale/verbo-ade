import { useState, type ReactElement } from 'react';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Branches } from '../hooks/use-branches.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A branch base de um projeto, embaixo dele na barra: um seletor com as branches do repositório. É
 * de onde os sandboxes saem quando não se diz outra, gravada no `.verbo/verbo.yaml` (do time todo).
 */
export function BaseComponent({ branches }: { readonly branches: Branches }): ReactElement {
  const wording = useWording();
  const [error, setError] = useState<string | undefined>();
  const { state, base } = branches;
  if (state.status === 'failed')
    return (
      <Text size="small" tone="danger">
        {wording.branchesFailed}
      </Text>
    );
  const listed = state.status === 'ready' ? state.branches : [];
  return (
    <Stack align="stretch" gap="tiny">
      <Text size="small" tone="faint">
        {wording.base}
      </Text>
      <Dropdown
        heading={{ title: wording.base, hint: wording.baseHint }}
        items={listed.map((branch) => ({ id: branch, content: branch }))}
        label={wording.base}
        onChoose={(branch) =>
          void branches.choose(branch).then((failure) => setError(failure?.message))
        }
        selected={base ?? ''}
        value={base ?? '—'}
      />
      {error !== undefined && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
    </Stack>
  );
}
