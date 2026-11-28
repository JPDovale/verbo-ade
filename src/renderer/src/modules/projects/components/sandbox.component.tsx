import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Sandbox, SandboxStatus } from '../../../../../shared/schemas/sandbox.schema';
import { useLog } from '../hooks/use-log.hook';
import { useWording } from '../hooks/use-wording.hook';
import { StatusComponent } from './status.component';

/** Os estados em que a aplicação está (ou vai estar) de pé: o botão é o de parar. */
const UP: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/** O que a janela de um sandbox pode pedir. */
export interface SandboxActions {
  readonly start: () => void;
  readonly stop: () => void;
  readonly remove: () => void;
  /** Passa a trabalhar na cópia do sandbox (os chats e os agentes rodam nela). */
  readonly use: () => void;
}

/** O nome de uma porta: o serviço e a porta do container, nas de um compose; senão, a variável. */
function labelOf(variable: string): string {
  const compose = /^COMPOSE_(.+?)_(\d+)(?:_\d+)?$/.exec(variable);
  const [, service, target] = compose ?? [];
  if (service === undefined || target === undefined) return variable;
  return `${service.toLowerCase().replaceAll('_', '-')} · ${target}`;
}

/** As portas do sandbox, uma por linha: o serviço, a variável e o endereço. */
function Ports({ sandbox }: { readonly sandbox: Sandbox }): ReactElement {
  const ports = Object.entries(sandbox.ports);
  if (ports.length === 0)
    return (
      <Text size="small" tone="faint">
        —
      </Text>
    );
  return (
    <Card>
      {ports.map(([variable, port]) => (
        <SettingRow description={variable} key={variable} title={labelOf(variable)}>
          <Text inline size="small" tone="muted">
            {`localhost:${String(port)}`}
          </Text>
        </SettingRow>
      ))}
    </Card>
  );
}

/** O endereço da aplicação, como link, enquanto ela está no ar (antes, um traço). */
function Address({ sandbox }: { readonly sandbox: Sandbox }): ReactElement {
  if (sandbox.url === null || sandbox.status !== 'running')
    return (
      <Text inline size="small" tone="faint">
        —
      </Text>
    );
  return <Link href={sandbox.url}>{sandbox.url}</Link>;
}

/**
 * Um sandbox, numa janela: o estado, de onde ele saiu, a pasta da cópia, as portas só dele e o
 * endereço (com a aplicação no ar); subir ou parar, trabalhar nele, apagá-lo; e a saída da aplicação.
 */
export function SandboxComponent({
  sandbox,
  using,
  actions,
}: {
  readonly sandbox: Sandbox;
  /** A pessoa já está trabalhando na cópia dele. */
  readonly using: boolean;
  readonly actions: SandboxActions;
}): ReactElement {
  const wording = useWording();
  const log = useLog(sandbox.id);
  const up = UP.includes(sandbox.status);
  return (
    <Stack align="stretch" gap="medium">
      <Stack direction="row" gap="small" align="center">
        <StatusComponent status={sandbox.status} />
        <Text inline size="small" tone="muted">
          {wording.status(sandbox.status)}
        </Text>
      </Stack>
      {sandbox.error !== null && <Text tone="danger">{sandbox.error}</Text>}
      <Card>
        <SettingRow description={sandbox.from} title={wording.branch}>
          <Text inline size="small">
            {sandbox.branch ?? wording.detached(sandbox.from)}
          </Text>
        </SettingRow>
        <SettingRow description={sandbox.path} title={wording.folder}>
          <Text inline size="small" tone="faint">
            {sandbox.id}
          </Text>
        </SettingRow>
        <SettingRow description="" title={wording.address}>
          <Address sandbox={sandbox} />
        </SettingRow>
      </Card>
      <Field title={wording.ports}>
        <Ports sandbox={sandbox} />
      </Field>
      <Stack direction="row" gap="small" wrap>
        <Button
          disabled={sandbox.status === 'stopping'}
          icon={up ? 'stop' : 'test'}
          onPress={up ? actions.stop : actions.start}
          variant="primary"
        >
          {up ? wording.stop : wording.start}
        </Button>
        <Button disabled={using} icon="terminal" onPress={actions.use}>
          {using ? wording.inUse : wording.useAsPlace}
        </Button>
        <Button icon="remove" onPress={actions.remove} variant="quiet">
          {wording.removeSandbox}
        </Button>
      </Stack>
      <Field title={wording.output}>
        <Output text={log === '' ? wording.noOutput : log} />
      </Field>
    </Stack>
  );
}
