import type { ReactElement } from 'react';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { Badge } from '../../../design-system/primitives/badge.primitive';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Code } from '../../../design-system/primitives/code.primitive';
import { Panel } from '../../../design-system/primitives/panel.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useDefinitions } from '../hooks/use-definitions.hook';

/** A seção Agentes: os agentes definidos em ~/.imago/agents, um por linha. */
export function PanelComponent(): ReactElement {
  const state = useDefinitions();
  return (
    <Panel>
      <SectionHeader title="Agentes">
        <Code>~/.imago/agents</Code>
      </SectionHeader>
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.error.message}
        </Text>
      )}
      {state.status === 'ready' && state.agents.length === 0 && (
        <Text size="small" tone="faint">
          Nenhum agente ainda.
        </Text>
      )}
      {state.status === 'ready' && state.agents.length > 0 && (
        <Card>
          {state.agents.map((agent) => (
            <Row key={agent.slug}>
              <Brand name={agent.runtime.provider} size="small" />
              <Text inline size="small">
                {agent.name}
              </Text>
              <Text inline size="small" tone="faint">
                {agent.description}
              </Text>
            </Row>
          ))}
        </Card>
      )}
      {state.status === 'ready' &&
        state.invalid.map((finding) => (
          <Badge key={finding.path} tone="warning">
            {finding.message}
          </Badge>
        ))}
    </Panel>
  );
}
