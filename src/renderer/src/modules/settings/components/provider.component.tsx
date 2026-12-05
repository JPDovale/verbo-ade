import type { ReactElement } from 'react';
import type { Connection, Provider } from '../../../../../shared/schemas/connection.schema';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { AccountComponent } from './account.component';
import { useText } from '../../language/hooks/use-text.hook';

export interface ProviderProps {
  readonly provider: Provider;
  /** O nome do harness, como o adapter dele se declara. */
  readonly label: string;
  readonly connections: readonly Connection[];
  readonly onConnect: () => void;
  readonly onReconnect: (connection: Connection) => void;
  readonly onRemove: (id: string) => void;
  readonly onMcps: (connection: Connection) => void;
  readonly onChecked?: (() => void) | undefined;
}

/** Um harness: a marca, o botão de conectar e as contas dele, uma por linha. */
export function ProviderComponent({
  provider,
  label,
  connections,
  onConnect,
  onReconnect,
  onRemove,
  onMcps,
  onChecked,
}: ProviderProps): ReactElement {
  const text = useText();
  return (
    <Card>
      <Row>
        <Brand name={provider} />
        <Text inline>{label}</Text>
        <Spacer />
        {connections.length === 0 ? (
          <Button icon="add" onPress={onConnect}>
            {text.connect}
          </Button>
        ) : (
          <IconButton icon="add" label={text.connectAnother} onPress={onConnect} shape="small" />
        )}
      </Row>
      {connections.map((connection) => (
        <AccountComponent
          connection={connection}
          key={connection.id}
          onChecked={onChecked}
          onMcps={onMcps}
          onReconnect={onReconnect}
          onRemove={onRemove}
        />
      ))}
    </Card>
  );
}
