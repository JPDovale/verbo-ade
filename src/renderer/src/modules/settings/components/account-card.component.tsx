import type { ReactElement } from 'react';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { Badge } from '../../../design-system/primitives/badge.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useAccount, type AccountState } from '../hooks/use-account.hook';

const PROVIDERS = { 'claude-code': 'Claude Code', codex: 'Codex' } as const;
const AUTHS = { subscription: 'Assinatura', 'api-key': 'API key' } as const;

function StatusBadge({ status }: Pick<AccountState, 'status'>): ReactElement {
  if (status === undefined) return <Badge>Verificando…</Badge>;
  return status.signedIn ? (
    <Badge tone="success">Conectada</Badge>
  ) : (
    <Badge tone="warning">Não conectada</Badge>
  );
}

export interface AccountCardProps {
  readonly connection: Connection;
  readonly onRemove: (id: string) => void;
}

/** Uma conta de harness: o estado dela, o login (por assinatura), um teste e a remoção. */
export function AccountCardComponent({ connection, onRemove }: AccountCardProps): ReactElement {
  const account = useAccount(connection.id);
  const needsLogin = connection.auth === 'subscription' && account.status?.signedIn === false;
  return (
    <Card>
      <Stack align="center" direction="row" gap="small">
        <Text>{connection.label}</Text>
        <Badge>{PROVIDERS[connection.provider]}</Badge>
        <Badge>{AUTHS[connection.auth]}</Badge>
        <StatusBadge status={account.status} />
      </Stack>
      {account.status && (
        <Text size="small" tone="muted">
          {account.status.detail}
        </Text>
      )}
      <Stack direction="row" gap="small">
        {needsLogin && (
          <Button disabled={account.busy} icon="login" onPress={account.login} variant="primary">
            Fazer login
          </Button>
        )}
        <Button disabled={account.busy} icon="test" onPress={account.test}>
          Testar
        </Button>
        <Button icon="remove" onPress={() => onRemove(connection.id)} variant="danger">
          Remover
        </Button>
      </Stack>
      {account.notice && (
        <Text size="small" tone="muted">
          {account.notice}
        </Text>
      )}
    </Card>
  );
}
