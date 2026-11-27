import type { ReactElement } from 'react';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useConnect } from '../hooks/use-connect.hook';
import { useConnections } from '../hooks/use-connections.hook';
import { ConnectDialogComponent } from './connect-dialog.component';
import { ProviderComponent } from './provider.component';

const PROVIDERS = ['claude-code', 'codex'] as const;

/** As conexões: cada harness (Claude Code, Codex) com as contas dele. */
export function ConnectionsComponent(): ReactElement {
  const connections = useConnections();
  const { state } = connections;
  const all = state.status === 'ready' ? state.connections : [];
  const connect = useConnect(all, () => void connections.reload());
  return (
    <Stack align="stretch" gap="small">
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.error.message}
        </Text>
      )}
      {state.status === 'ready' &&
        PROVIDERS.map((provider) => (
          <ProviderComponent
            connections={all.filter((connection) => connection.provider === provider)}
            key={provider}
            onConnect={() => connect.open(provider)}
            onReconnect={connect.reconnect}
            onRemove={(id) => void connections.remove(id)}
            provider={provider}
          />
        ))}
      <ConnectDialogComponent connect={connect} />
    </Stack>
  );
}
