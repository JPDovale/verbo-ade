import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { LinkState } from '../../../../../shared/schemas/host.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { KnownServer } from '../hooks/use-servers.hook';
import { useMachineWording } from '../hooks/use-machine-wording.hook';

const TONES = {
  connected: 'positive',
  connecting: 'pending',
  offline: 'danger',
  refused: 'danger',
} as const satisfies Record<LinkState, string>;

/** O estado da conexão, o ponto e a palavra (só o servidor ativo tem um). */
function Link({ state }: { readonly state: LinkState | null }): ReactElement | null {
  const wording = useMachineWording();
  if (state === null) return null;
  return (
    <>
      <Dot label={wording.states[state]} tone={TONES[state]} />
      <Text inline size="small" tone="faint">
        {wording.states[state]}
      </Text>
    </>
  );
}

/** A linha de baixo: o endereço (os remotos) e, conectado, o nome e a versão do servidor. */
function placeOf(server: KnownServer, version: (version: string) => string): string {
  const info = server.info ? [server.info.name, version(server.info.version)] : [];
  return [server.address ?? '', ...info].filter((part) => part !== '').join(' · ');
}

export interface RemoteProps {
  readonly server: KnownServer;
  /** É o servidor que a interface usa agora. */
  readonly active: boolean;
  readonly onUse: (id: string) => void;
  readonly onRemove: (id: string) => void;
}

/**
 * Um servidor conhecido, numa linha: o estado da conexão (o ativo), o nome, onde ele está e a
 * versão; usar (os outros) e remover (os remotos). O erro da conexão aparece embaixo.
 */
export function RemoteComponent({ server, active, onUse, onRemove }: RemoteProps): ReactElement {
  const text = useText();
  const wording = useMachineWording();
  const place = placeOf(server, wording.version);
  return (
    <Row>
      <Icon name="machines" size="small" tone="faint" />
      <Stack align="stretch" fill gap="none">
        <Stack direction="row" gap="small">
          <Text inline size="small">
            {server.address === null ? wording.thisMachine : server.name}
          </Text>
          <Link state={server.state} />
        </Stack>
        {place !== '' && (
          <Text inline size="small" tone="faint">
            {place}
          </Text>
        )}
        {server.error !== null && (
          <Text size="small" tone="danger">
            {server.error}
          </Text>
        )}
      </Stack>
      {active ? (
        <Text inline size="small" tone="muted">
          {wording.inUse}
        </Text>
      ) : (
        <Button onPress={() => onUse(server.id)}>{wording.use}</Button>
      )}
      {server.address !== null && (
        <IconButton
          icon="remove"
          label={text.remove}
          onPress={() => onRemove(server.id)}
          shape="small"
          tone="danger"
        />
      )}
    </Row>
  );
}
