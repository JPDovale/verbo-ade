import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { CodeHostConnection } from '../hooks/use-code-host.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A hospedagem do código nas conexões, como o adapter dela a declara: a marca, o nome, o botão de
 * conectar (que abre a janela do login ao lado) e as contas desta máquina, uma por linha, pelo login
 * de lá. Enquanto o servidor não diz qual é a hospedagem, nada aparece.
 */
export function CodeHostComponent({
  connection,
}: {
  readonly connection: CodeHostConnection;
}): ReactElement | null {
  const text = useText();
  const wording = useWording();
  const { host, state } = connection;
  if (host === null) return null;
  const accounts = state.status === 'ready' ? state.accounts : [];
  return (
    <Card>
      <Row>
        <Brand name={host.id} />
        <Text inline>{host.label}</Text>
        <Spacer />
        {accounts.length === 0 ? (
          <Button icon="add" onPress={connection.connect}>
            {text.connect}
          </Button>
        ) : (
          <IconButton
            icon="add"
            label={text.connectAnother}
            onPress={connection.connect}
            shape="small"
          />
        )}
      </Row>
      {accounts.length === 0 && state.status !== 'failed' && (
        <Text size="small" tone="muted">
          {wording.hostHint}
        </Text>
      )}
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.error.message}
        </Text>
      )}
      {accounts.map((account) => (
        <Row key={account.id}>
          <Dot label={text.connected} tone="positive" />
          <Text inline size="small">
            {account.login}
          </Text>
          <Spacer />
          <IconButton
            icon="remove"
            label={text.remove}
            onPress={() => void connection.remove(account.id)}
            shape="small"
            tone="danger"
          />
        </Row>
      ))}
    </Card>
  );
}
