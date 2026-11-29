import type { ReactElement } from 'react';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';

/** Um agente numa linha de sala: o mascote, o nome e, se o nome não for ele, o codinome. */
export function MemberComponent({ agent }: { readonly agent: Agent }): ReactElement {
  return (
    <Stack direction="row" gap="small">
      <Mascot
        color={agent.avatar?.color ?? 'yellow'}
        seed={agent.slug}
        shape={agent.avatar?.shape ?? 'classic'}
        size="small"
      />
      <Text inline>{agent.name}</Text>
      {agent.codename && agent.codename !== agent.name && (
        <Text inline size="small" tone="faint">
          {agent.codename}
        </Text>
      )}
    </Stack>
  );
}
