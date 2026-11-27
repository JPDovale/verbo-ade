import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import { useServers, type ServersOptions } from '../hooks/use-servers.hook';
import { useMachineWording } from '../hooks/use-machine-wording.hook';
import { DevicesComponent } from './devices.component';
import { HostComponent } from './host.component';
import { RemoteComponent } from './remote.component';
import { RemoteFormComponent } from './remote-form.component';

/**
 * A página Máquinas: os servidores que a interface conhece (este e os remotos), com o estado do
 * ativo, trocar de servidor, parear um remoto e remover; e, com o ativo conectado, o servidor em uso
 * (o acesso pela rede) e as máquinas pareadas com ele.
 */
export function MachinesComponent({
  options,
}: {
  readonly options?: ServersOptions;
}): ReactElement {
  const wording = useMachineWording();
  const servers = useServers(options);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const { state } = servers;
  const settle = (failure: AppError | undefined): void => setError(failure?.message ?? '');
  const list = state.status === 'ready' ? state.list : { active: '', servers: [] };
  const active = list.servers.find((server) => server.id === list.active);
  return (
    <>
      <Field title={wording.servers}>
        <Stack align="stretch" gap="small">
          <Text size="small" tone="faint">
            {wording.serversHint}
          </Text>
          <Card>
            {list.servers.map((server) => (
              <RemoteComponent
                active={server.id === list.active}
                key={server.id}
                onRemove={(id) => void servers.remove(id).then(settle)}
                onUse={(id) => void servers.select(id).then(settle)}
                server={server}
              />
            ))}
            {adding && <RemoteFormComponent onAdd={servers.add} onClose={() => setAdding(false)} />}
          </Card>
          {!adding && (
            <Stack direction="row" gap="small">
              <Spacer />
              <Button icon="add" onPress={() => setAdding(true)} variant="quiet">
                {wording.addRemote}
              </Button>
            </Stack>
          )}
        </Stack>
      </Field>
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.error.message}
        </Text>
      )}
      {error !== '' && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      {active?.state === 'connected' && (
        <>
          <HostComponent key={`host-${active.id}`} />
          <DevicesComponent key={`devices-${active.id}`} />
        </>
      )}
    </>
  );
}
