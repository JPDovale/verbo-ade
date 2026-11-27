import type { ReactElement } from 'react';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useAccount, type AccountState } from '../hooks/use-account.hook';

const AUTHS = { subscription: 'subscription', 'api-key': 'key' } as const;

/** O ponto de estado da conta: verificando, conectada ou fora. */
function dotOf(status: AccountState['status']) {
  if (status === undefined) return { tone: 'pending', label: 'Verificando' } as const;
  return status.signedIn
    ? ({ tone: 'positive', label: 'Conectada' } as const)
    : ({ tone: 'danger', label: status.detail } as const);
}

/** Como foi o último teste: o erro dele, ou um visto. */
function Outcome({ tested }: Pick<AccountState, 'tested'>): ReactElement | null {
  if (tested === undefined) return null;
  return tested.ok ? (
    <Icon name="ok" size="small" tone="positive" />
  ) : (
    <Text inline size="small" tone="danger">
      {tested.message}
    </Text>
  );
}

export interface AccountProps {
  readonly connection: Connection;
  readonly onReconnect: (connection: Connection) => void;
  readonly onRemove: (id: string) => void;
}

/** Uma conta, numa linha: o estado, o nome e as ações (entrar de novo, testar, remover). */
export function AccountComponent({
  connection,
  onReconnect,
  onRemove,
}: AccountProps): ReactElement {
  const account = useAccount(connection.id);
  const dot = dotOf(account.status);
  const signedIn = account.status?.signedIn === true;
  const canSignIn = connection.auth === 'subscription' && account.status?.signedIn === false;
  return (
    <Row>
      <Dot label={dot.label} tone={dot.tone} />
      <Icon name={AUTHS[connection.auth]} size="small" tone="faint" />
      <Text inline size="small">
        {connection.label}
      </Text>
      <Spacer />
      <Outcome tested={account.tested} />
      {canSignIn && (
        <IconButton
          icon="login"
          label="Entrar de novo"
          onPress={() => onReconnect(connection)}
          shape="small"
        />
      )}
      <IconButton
        disabled={!signedIn || account.testing}
        icon={account.testing ? 'loading' : 'test'}
        label="Testar"
        onPress={account.test}
        shape="small"
      />
      <IconButton
        icon="remove"
        label="Remover"
        onPress={() => onRemove(connection.id)}
        shape="small"
        tone="danger"
      />
    </Row>
  );
}
