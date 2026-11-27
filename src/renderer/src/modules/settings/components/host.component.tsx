import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useHost } from '../hooks/use-host.hook';
import { useMachineWording } from '../hooks/use-machine-wording.hook';
import { NetworkComponent } from './network.component';

/**
 * O servidor em uso: o nome, a versão e se tem turno rodando, e o acesso pela rede dele (ligar,
 * desligar, o host e a porta).
 */
export function HostComponent(): ReactElement | null {
  const wording = useMachineWording();
  const host = useHost();
  const { state } = host;
  if (state.status === 'loading') return null;
  if (state.status === 'failed')
    return (
      <Text size="small" tone="danger">
        {state.error.message}
      </Text>
    );
  const { server, busy, network } = state.host;
  return (
    <Field title={wording.current}>
      <Card>
        <Row>
          <Icon name="machines" size="small" tone="faint" />
          <Stack align="stretch" fill gap="none">
            <Text inline size="small">
              {server.name}
            </Text>
            <Text inline size="small" tone="faint">
              {wording.version(server.version)}
            </Text>
          </Stack>
          <Spacer />
          <Dot label={busy ? wording.busy : wording.idle} tone={busy ? 'pending' : 'positive'} />
          <Text inline size="small" tone="muted">
            {busy ? wording.busy : wording.idle}
          </Text>
        </Row>
        <NetworkComponent network={network} onApply={host.network} />
      </Card>
    </Field>
  );
}
