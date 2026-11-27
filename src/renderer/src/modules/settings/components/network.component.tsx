import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { HostStatus, Network } from '../../../../../shared/schemas/host.schema';
import { useMachineWording } from '../hooks/use-machine-wording.hook';

/** A porta digitada, se for uma porta de verdade (1 a 65535). */
function portOf(typed: string): number | undefined {
  const port = Number(typed.trim());
  return Number.isInteger(port) && port >= 1 && port <= 65_535 ? port : undefined;
}

export interface NetworkProps {
  readonly network: HostStatus['network'];
  /** Aplica o acesso pela rede na hora: o erro, se não deu. */
  readonly onApply: (network: Network) => Promise<AppError | undefined>;
}

/**
 * O acesso pela rede do servidor em uso: ligado ou não (e onde), ligar e desligar, e o host e a
 * porta em que ele escuta, aplicados na hora.
 */
export function NetworkComponent({ network, onApply }: NetworkProps): ReactElement {
  const wording = useMachineWording();
  const [host, setHost] = useState(network.host);
  const [port, setPort] = useState(String(network.port));
  const [error, setError] = useState('');
  const apply = (enabled: boolean): void => {
    const number = portOf(port);
    if (number === undefined) {
      setError(wording.badPort);
      return;
    }
    void onApply({ enabled, host: host.trim(), port: number }).then((failure) =>
      setError(failure?.message ?? ''),
    );
  };
  const where = `${network.tls ? 'wss' : 'ws'}://${network.host}:${String(network.port)}`;
  return (
    <>
      <SettingRow
        description={network.enabled ? wording.networkOn(where) : wording.networkOff}
        title={wording.network}
      >
        <Button
          onPress={() => apply(!network.enabled)}
          variant={network.enabled ? 'secondary' : 'primary'}
        >
          {network.enabled ? wording.turnOff : wording.turnOn}
        </Button>
      </SettingRow>
      <Row>
        <Stack align="stretch" fill gap="small">
          <Stack direction="row" gap="small">
            <Stack align="stretch" fill gap="none">
              <Field title={wording.host}>
                <TextField label={wording.host} onChange={setHost} value={host} />
              </Field>
            </Stack>
            <Field title={wording.port}>
              <TextField label={wording.port} onChange={setPort} value={port} />
            </Field>
          </Stack>
          {error !== '' && (
            <Text size="small" tone="danger">
              {error}
            </Text>
          )}
          {network.enabled && (
            <Stack direction="row" gap="small">
              <Spacer />
              <Button onPress={() => apply(true)}>{wording.apply}</Button>
            </Stack>
          )}
        </Stack>
      </Row>
    </>
  );
}
