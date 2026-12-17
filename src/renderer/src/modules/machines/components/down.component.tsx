import type { ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Machine } from '../hooks/use-fleet.hook';
import { useRemotes } from '../hooks/use-remotes.hook';
import { useSignal } from '../hooks/use-signal.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface DownProps {
  /** A máquina em foco, sem conexão. */
  readonly machine: Machine;
  /** Lê as máquinas de novo (depois de pedir a reconexão). */
  readonly onChanged: () => void;
  /** Volta para esta máquina (a local). */
  readonly onHome: () => void;
  /** Vai às Configurações → Máquinas, onde se vê e se resolve o que falta. */
  readonly onManage: () => void;
}

/**
 * A máquina em foco está sem conexão: no lugar das janelas dela, uma só, que diz qual máquina é, o
 * estado em palavras, o que fazer e o que o `ssh` disse, com as saídas: tentar de novo agora, voltar
 * para esta máquina, ou abrir as máquinas nas Configurações. Nada dela é lido enquanto isso; quando a
 * conexão volta, o trabalho dela monta de novo. Com ela conectada, nada aparece.
 */
export function DownComponent({
  machine,
  onChanged,
  onHome,
  onManage,
}: DownProps): ReactElement | null {
  const wording = useWording();
  const signal = useSignal()(machine.state);
  const remotes = useRemotes(onChanged);
  if (machine.state === 'connected') return null;
  const busy = remotes.busy === machine.id;
  return (
    <Window
      centered
      header={
        <>
          <Icon name="machines" size="small" tone="faint" />
          <Text inline>{machine.name}</Text>
        </>
      }
    >
      <Stack gap="small">
        <Text size="heading">{wording.downTitle(machine.name)}</Text>
        <Stack direction="row" gap="small">
          <Dot label={signal.label} tone={signal.tone} />
          <Text inline tone="muted">
            {signal.label}
          </Text>
        </Stack>
        <Text size="small" tone="muted">
          {wording.advice[machine.state]}
        </Text>
        {machine.error !== null && (
          <Text mono size="small" tone="faint">
            {machine.error}
          </Text>
        )}
        {remotes.error !== undefined && (
          <Text size="small" tone="danger">
            {remotes.error}
          </Text>
        )}
        <Stack direction="row" gap="small" wrap>
          <Button
            disabled={busy}
            icon={busy ? 'loading' : 'reload'}
            onPress={() => remotes.reconnect(machine.id)}
            variant="primary"
          >
            {wording.reconnect}
          </Button>
          <Button onPress={onHome}>{wording.backHome}</Button>
          <Button onPress={onManage} variant="quiet">
            {wording.openMachines}
          </Button>
        </Stack>
      </Stack>
    </Window>
  );
}
