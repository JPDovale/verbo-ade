import type { ReactElement, ReactNode } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Link } from '../../../design-system/primitives/link.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type {
  Sandbox,
  SandboxStatus,
  SandboxUsage,
} from '../../../../../shared/schemas/sandbox.schema';
import { useLog } from '../hooks/use-log.hook';
import { useWording } from '../hooks/use-wording.hook';
import { SpentComponent } from './spent.component';
import { StatusComponent } from './status.component';

/** Os estados em que a aplicação está (ou vai estar) de pé: o botão é o de parar. */
const UP: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/** O que a janela de um sandbox pode pedir. */
export interface SandboxActions {
  readonly start: () => void;
  readonly stop: () => void;
  readonly remove: () => void;
}

/** As portas do sandbox, uma por linha: o serviço, a variável e o endereço. */
function Ports({ sandbox }: { readonly sandbox: Sandbox }): ReactElement {
  const wording = useWording();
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
        <SettingRow description={variable} key={variable} title={wording.portName(variable)}>
          <Text inline size="small" tone="muted">
            {wording.localhost(port)}
          </Text>
        </SettingRow>
      ))}
    </Card>
  );
}

/**
 * Uma linha do cartão com um detalhe que pode ser comprido: o título e, embaixo, o detalhe (cortado
 * na largura, inteiro ao passar o mouse; num caminho, pelo começo, com a pasta do fim à vista) e, à
 * direita (ou embaixo, quando não cabe), o valor.
 */
function Line({
  title,
  detail,
  tail = false,
  children,
}: {
  readonly title: string;
  readonly detail: string;
  readonly tail?: boolean;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Row>
      <Stack align="stretch" fill gap="none">
        <Text inline size="small">
          {title}
        </Text>
        <Text inline size="small" tail={tail} tone="faint" whole>
          {detail}
        </Text>
      </Stack>
      {children}
    </Row>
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
 * Um sandbox, numa janela: o estado, de onde ele saiu, a pasta da cópia (cortada pelo começo num
 * painel estreito, inteira ao passar o mouse, como a branch), o consumo de agora (a
 * aplicação e os containers), as portas só dele e o endereço (com a aplicação no ar); subir ou parar
 * e apagá-lo; e a saída da aplicação.
 */
export function SandboxComponent({
  sandbox,
  actions,
  usage,
}: {
  readonly sandbox: Sandbox;
  readonly actions: SandboxActions;
  /** O quanto ele gasta agora (sem leitura ainda, um traço). */
  readonly usage?: SandboxUsage | undefined;
}): ReactElement {
  const wording = useWording();
  const log = useLog(sandbox.id);
  const up = UP.includes(sandbox.status);
  return (
    <Stack align="stretch" gap="medium">
      <Stack direction="row" gap="small" align="center">
        <StatusComponent health={sandbox.health} status={sandbox.status} />
        <Text inline size="small" tone="muted">
          {wording.sandboxState(sandbox)}
        </Text>
      </Stack>
      {sandbox.error !== null && <Text tone="danger">{sandbox.error}</Text>}
      <Card>
        <Line detail={sandbox.from} title={wording.branch}>
          <Text inline size="small" whole>
            {sandbox.branch ?? wording.detached(sandbox.from)}
          </Text>
        </Line>
        <Line detail={sandbox.path} tail title={wording.folder}>
          <Text inline size="small" tone="faint" whole>
            {sandbox.id}
          </Text>
        </Line>
        <SettingRow description="" title={wording.address}>
          <Address sandbox={sandbox} />
        </SettingRow>
        <SettingRow description="" title={wording.usageTitle}>
          {usage === undefined ? (
            <Text inline size="small" tone="faint">
              —
            </Text>
          ) : (
            <SpentComponent spent={usage} />
          )}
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
