import type { ReactElement } from 'react';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useHarnesses } from '../hooks/use-harnesses.hook';
import type { Connect } from '../hooks/use-connect.hook';
import type { Connections } from '../hooks/use-connections.hook';
import { ProviderComponent } from './provider.component';

export interface ConnectionsProps {
  readonly connections: Connections;
  /** Conectar abre uma janela nova, ao lado, com o login. */
  readonly connect: Connect;
  /** Os MCPs de uma conta abrem numa janela nova, ao lado. */
  readonly onMcps: (connection: Connection) => void;
}

/** As conexões: cada harness que o servidor tem, na ordem dele, com as contas dele. */
export function ConnectionsComponent({
  connections,
  connect,
  onMcps,
}: ConnectionsProps): ReactElement {
  const { state } = connections;
  const harnesses = useHarnesses();
  const all = state.status === 'ready' ? state.connections : [];
  return (
    <Stack align="stretch" gap="small">
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.error.message}
        </Text>
      )}
      {state.status === 'ready' &&
        harnesses.map((harness) => (
          <ProviderComponent
            connections={all.filter((connection) => connection.provider === harness.id)}
            key={harness.id}
            label={harness.label}
            onChecked={() => void connections.reload()}
            onConnect={() => connect.open(harness.id)}
            onMcps={onMcps}
            onReconnect={connect.reconnect}
            onRemove={(id) => void connections.remove(id)}
            provider={harness.id}
          />
        ))}
    </Stack>
  );
}
