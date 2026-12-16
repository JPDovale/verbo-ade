import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Machine } from '../hooks/use-fleet.hook';
import type { Remotes } from '../hooks/use-remotes.hook';
import { useSignal } from '../hooks/use-signal.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface RemoteProps {
  readonly machine: Machine;
  readonly remotes: Remotes;
}

/** O que se diz de uma máquina embaixo do nome: conectada, o servidor de lá; senão, o que fazer. */
function Detail({ machine }: Pick<RemoteProps, 'machine'>): ReactElement {
  const wording = useWording();
  const signal = useSignal()(machine.state);
  if (machine.state === 'connected')
    return (
      <Stack direction="row" gap="small">
        <Text inline size="small" tone="faint">
          {machine.local ? wording.thisMachine : signal.label}
        </Text>
        {machine.server !== null && (
          <Text inline size="small" tone="faint">
            {wording.serverVersion(machine.server.version)}
          </Text>
        )}
      </Stack>
    );
  return (
    <>
      <Text size="small" tone="muted">
        {wording.advice[machine.state]}
      </Text>
      {machine.error !== null && (
        <Text mono size="small" tone="faint">
          {machine.error}
        </Text>
      )}
    </>
  );
}

/**
 * Uma máquina na lista das Configurações: o ponto do estado, o nome, o endereço (nas remotas) e,
 * embaixo, o estado em texto claro: conectada, a versão do servidor de lá; senão, o que fazer e o que
 * o `ssh` disse. Uma remota tem as ações à direita: reconectar e remover, este com a confirmação na
 * própria linha. Esta máquina não tem ação nenhuma.
 */
export function RemoteComponent({ machine, remotes }: RemoteProps): ReactElement {
  const wording = useWording();
  const signal = useSignal()(machine.state);
  const [asking, setAsking] = useState(false);
  const busy = remotes.busy === machine.id;
  return (
    <>
      <Row>
        <Dot label={signal.label} tone={signal.tone} />
        <Stack align="stretch" fill gap="none">
          <Stack direction="row" gap="small">
            <Text inline size="small" whole>
              {machine.name}
            </Text>
            {machine.address !== null && (
              <Text inline mono size="small" tone="faint" whole>
                {machine.address}
              </Text>
            )}
          </Stack>
          <Detail machine={machine} />
        </Stack>
        {!machine.local && !asking && (
          <>
            <IconButton
              disabled={busy}
              icon={busy ? 'loading' : 'reload'}
              label={wording.reconnect}
              onPress={() => remotes.reconnect(machine.id)}
              shape="small"
            />
            <IconButton
              disabled={busy}
              icon="remove"
              label={wording.remove(machine.name)}
              onPress={() => setAsking(true)}
              shape="small"
              tone="danger"
            />
          </>
        )}
      </Row>
      {asking && (
        <Row>
          <Text size="small" tone="muted">
            {wording.removeHint(machine.name)}
          </Text>
          <Spacer />
          <Button onPress={() => setAsking(false)} variant="quiet">
            {wording.cancel}
          </Button>
          <Button
            onPress={() => {
              setAsking(false);
              remotes.remove(machine.id);
            }}
            variant="primary"
          >
            {wording.removeConfirm}
          </Button>
        </Row>
      )}
    </>
  );
}
