import type { ReactElement, ReactNode } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Os servidores MCP que o agente pode usar, cada um com todas ou quantas ferramentas (nenhum, nada). */
function Access({ mcp }: { readonly mcp: Agent['mcp'] }): ReactElement | null {
  const wording = useWording();
  if (!mcp || mcp.length === 0) return null;
  return (
    <Field title={wording.mcp}>
      {mcp.map((access) => (
        <Text key={access.server} size="small">
          {`${access.server} · ${access.tools ? wording.someTools(access.tools.length) : wording.allTools}`}
        </Text>
      ))}
    </Field>
  );
}

/**
 * Um agente: o mascote dele, o nome e o codinome, o modelo com o esforço, o que vier depois (num
 * projeto, como ele roda para a pessoa), os MCPs e o prompt.
 */
export function AgentComponent({
  agent,
  children,
}: {
  readonly agent: Agent;
  readonly children?: ReactNode;
}): ReactElement {
  const text = useText();
  const { runtime } = agent;
  const effort = runtime.provider === 'codex' ? runtime.reasoningEffort : runtime.effort;
  return (
    <Stack align="stretch" gap="large">
      <Stack direction="row" gap="large">
        <Mascot
          color={agent.avatar?.color ?? 'yellow'}
          floating
          seed={agent.slug}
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
      {children}
      <Access mcp={agent.mcp} />
      <Field title={text.prompt}>
        <Text tone={agent.systemPrompt ? 'default' : 'faint'}>
          {agent.systemPrompt || text.noPrompt}
        </Text>
      </Field>
    </Stack>
  );
}
