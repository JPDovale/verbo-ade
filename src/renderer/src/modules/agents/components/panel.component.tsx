import type { ReactElement } from 'react';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { Badge } from '../../../design-system/primitives/badge.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Code } from '../../../design-system/primitives/code.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useDefinitions } from '../hooks/use-definitions.hook';

const PROVIDERS = { 'claude-code': 'Claude Code', codex: 'Codex' } as const;

/** A seção Agentes: os agentes definidos, ou como criar o primeiro. */
export function PanelComponent(): ReactElement {
  const state = useDefinitions();
  return (
    <Stack align="start" gap="medium">
      <SectionHeader title="Agentes">
        Cada agente é um arquivo em <Code>~/.imago/agents/&lt;nome&gt;.md</Code>: o comportamento
        dele (modelo, esforço, aprovações) e o prompt de sistema.
      </SectionHeader>
      {state.status === 'loading' && <Text tone="muted">Carregando agentes…</Text>}
      {state.status === 'failed' && <Text tone="muted">{state.error.message}</Text>}
      {state.status === 'ready' && state.agents.length === 0 && (
        <Text tone="muted">Nenhum agente ainda.</Text>
      )}
      {state.status === 'ready' &&
        state.agents.map((agent) => (
          <Card key={agent.slug}>
            <Stack align="center" direction="row" gap="small">
              <Text>{agent.name}</Text>
              <Badge>{PROVIDERS[agent.runtime.provider]}</Badge>
            </Stack>
            <Text size="small" tone="muted">
              {agent.description}
            </Text>
          </Card>
        ))}
      {state.status === 'ready' &&
        state.invalid.map((finding) => (
          <Badge key={finding.path} tone="warning">
            {finding.message}
          </Badge>
        ))}
    </Stack>
  );
}
