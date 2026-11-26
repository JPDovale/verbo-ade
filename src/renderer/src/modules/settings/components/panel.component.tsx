import type { ReactElement } from 'react';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { VersionsComponent } from '../../system/components/versions.component';
import { useConnections } from '../hooks/use-connections.hook';
import { AccountCardComponent } from './account-card.component';
import { ConnectionFormComponent } from './connection-form.component';

/** A seção Configurações: os harnesses conectados (Claude Code, Codex) e as versões do app. */
export function PanelComponent(): ReactElement {
  const connections = useConnections();
  const { state } = connections;
  return (
    <Stack align="start" gap="large">
      <SectionHeader title="Configurações">
        Os harnesses que rodam os agentes. Cada conta roda isolada, na sua própria pasta: dá para
        ter mais de uma conta do mesmo harness.
      </SectionHeader>
      <ConnectionFormComponent onAdd={connections.add} />
      {state.status === 'loading' && <Text tone="muted">Carregando contas…</Text>}
      {state.status === 'failed' && <Text tone="muted">{state.error.message}</Text>}
      {state.status === 'ready' &&
        state.connections.map((connection) => (
          <AccountCardComponent
            connection={connection}
            key={connection.id}
            onRemove={(id) => void connections.remove(id)}
          />
        ))}
      <VersionsComponent />
    </Stack>
  );
}
