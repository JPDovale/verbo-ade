import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Device } from '../../../../../shared/schemas/host.schema';
import type { AppError } from '../../../../../shared/kernel/error';
import { useDevices } from '../hooks/use-devices.hook';
import { useMachineWording } from '../hooks/use-machine-wording.hook';

/** Uma máquina pareada, numa linha: o nome, quando foi pareada e revogar. */
function DeviceRow({
  device,
  onRevoke,
}: {
  readonly device: Device;
  readonly onRevoke: (id: string) => void;
}): ReactElement {
  const wording = useMachineWording();
  return (
    <Row>
      <Icon name="machines" size="small" tone="faint" />
      <Stack align="stretch" fill gap="none">
        <Text inline size="small">
          {device.name}
        </Text>
        <Text inline size="small" tone="faint">
          {wording.pairedOn(device.paired.slice(0, 10))}
        </Text>
      </Stack>
      <IconButton
        icon="remove"
        label={wording.revoke}
        onPress={() => onRevoke(device.id)}
        shape="small"
        tone="danger"
      />
    </Row>
  );
}

/**
 * As máquinas pareadas com o servidor em uso: criar um código de pareamento (o código e por quanto
 * tempo vale aparecem embaixo, para digitar na outra máquina), a lista delas e revogar uma.
 */
export function DevicesComponent(): ReactElement {
  const wording = useMachineWording();
  const devices = useDevices();
  const [error, setError] = useState('');
  const { state, pairing } = devices;
  const settle = (failure: AppError | undefined): void => setError(failure?.message ?? '');
  return (
    <>
      <Field title={wording.pair}>
        <Card>
          <SettingRow description={wording.pairHint} title={wording.pair}>
            <Button icon="key" onPress={() => void devices.pair().then(settle)}>
              {wording.newCode}
            </Button>
          </SettingRow>
          {pairing && (
            <Row>
              <Text inline size="heading">
                {pairing.code}
              </Text>
              <Spacer />
              <Text inline size="small" tone="faint">
                {wording.validFor(pairing.minutes)}
              </Text>
            </Row>
          )}
        </Card>
      </Field>
      {error !== '' && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.error.message}
        </Text>
      )}
      {state.status === 'ready' && (
        <Field title={wording.devices}>
          <Card>
            {state.devices.length === 0 && (
              <Row>
                <Text inline size="small" tone="faint">
                  {wording.noDevices}
                </Text>
              </Row>
            )}
            {state.devices.map((device) => (
              <DeviceRow
                device={device}
                key={device.id}
                onRevoke={(id) => void devices.revoke(id).then(settle)}
              />
            ))}
          </Card>
        </Field>
      )}
    </>
  );
}
