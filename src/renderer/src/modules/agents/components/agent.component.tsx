import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Um agente: o mascote dele, o nome e o codinome, o modelo com o esforço, e o prompt. */
export function AgentComponent({ agent }: { readonly agent: Agent }): ReactElement {
  const text = useText();
  const { runtime } = agent;
  const effort = runtime.provider === 'codex' ? runtime.reasoningEffort : runtime.effort;
  return (
    <Stack align="stretch" gap="large">
      <Stack direction="row" gap="large">
        <Mascot
          color={agent.avatar?.color ?? 'yellow'}
          floating
          shape={agent.avatar?.shape ?? 'classic'}
          size="large"
        />
        <Stack align="start" gap="tiny">
          <Text size="heading">{agent.name}</Text>
          {agent.codename && (
            <Text size="small" tone="muted">
              {`${text.codename}: ${agent.codename}`}
            </Text>
          )}
          <Stack direction="row" gap="small">
            <Brand name={runtime.provider} size="small" />
            <Text inline size="small" tone="faint">
              {`${runtime.model} · ${text.efforts[effort]}`}
            </Text>
          </Stack>
        </Stack>
      </Stack>
      <Field title={text.prompt}>
        <Text tone={agent.systemPrompt ? 'default' : 'faint'}>
          {agent.systemPrompt || text.noPrompt}
        </Text>
      </Field>
    </Stack>
  );
}
