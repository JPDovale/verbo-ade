import { useState, type ReactElement } from 'react';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { ValueLink } from '../../../design-system/primitives/value-link.primitive';
import type {
  Sandbox,
  SandboxStatus,
  SandboxUsage,
} from '../../../../../shared/schemas/sandbox.schema';
import { useWording } from '../hooks/use-wording.hook';
import { ContainersComponent } from './containers.component';
import { SpentComponent } from './spent.component';
import { StatusComponent } from './status.component';

/** Os estados em que a aplicação está (ou vai estar) de pé: o botão é o de parar. */
const UP: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/** As portas do sandbox: o serviço e o número, que abre no navegador do app. */
function Ports({
  sandbox,
  onVisit,
}: {
  readonly sandbox: Sandbox;
  readonly onVisit: (port: number) => void;
}): ReactElement {
  const wording = useWording();
  return (
    <Stack align="stretch" gap="none">
      {Object.entries(sandbox.ports).map(([variable, port]) => (
        <ValueLink
          key={variable}
          label={wording.openPort(port)}
          name={wording.portName(variable)}
          onPress={() => onVisit(port)}
          value={String(port)}
        />
      ))}
    </Stack>
  );
}

/**
 * Um sandbox na seção lateral de um chat, numa linha que se abre: o ponto de estado, a branch, o
 * consumo de agora (no ar), o terminal e subir ou parar; aberta, as portas e os containers dos
 * composes (o que sobe na próxima vez, e parar um só). Caído, o erro fica à vista.
 */
export function DockedComponent({
  sandbox,
  onStart,
  onStop,
  onVisit,
  onTerminal,
  usage,
}: {
  readonly sandbox: Sandbox;
  /** O quanto ele gasta agora (sem leitura ainda, nada aparece). */
  readonly usage?: SandboxUsage | undefined;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onVisit: (port: number) => void;
  readonly onTerminal: () => void;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  const up = UP.includes(sandbox.status);
  const branch = sandbox.branch ?? wording.detached(sandbox.from);
  return (
    <Stack align="stretch" gap="tiny">
      <Disclosure
        action={
          <>
            <IconButton
              icon="terminal"
              label={wording.openTerminal}
              onPress={onTerminal}
              shape="tiny"
              tone="raised"
            />
            <IconButton
              disabled={sandbox.status === 'stopping'}
              icon={up ? 'stop' : 'test'}
              label={up ? wording.stop : wording.start}
              onPress={up ? onStop : onStart}
              shape="tiny"
              tone="raised"
            />
          </>
        }
        label={`${branch}: ${wording.status(sandbox.status)}`}
        onToggle={() => setOpen((current) => !current)}
        open={open}
        summary={
          <>
            <StatusComponent status={sandbox.status} />
            <Text inline size="small">
              {branch}
            </Text>
            {up && usage !== undefined && <SpentComponent spent={usage} />}
          </>
        }
      >
        <Ports onVisit={onVisit} sandbox={sandbox} />
        <ContainersComponent id={sandbox.id} />
      </Disclosure>
      {sandbox.error !== null && (
        <Text size="small" tone="danger">
          {sandbox.error}
        </Text>
      )}
    </Stack>
  );
}
