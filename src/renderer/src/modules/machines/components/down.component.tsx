import type { ReactElement, ReactNode } from 'react';
import { SYNC_BLOCKING } from '../../../../../shared/schemas/remote.schema';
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
import { SyncComponent } from './sync.component';

export interface DownProps {
  /** A máquina em foco, sem conexão (ou bloqueada pela sincronização). */
  readonly machine: Machine;
  /** Lê as máquinas de novo (depois de pedir a reconexão). */
  readonly onChanged: () => void;
  /** Volta para esta máquina (a local). */
  readonly onHome: () => void;
  /** Vai às Configurações → Máquinas, onde se vê e se resolve o que falta. */
  readonly onManage: () => void;
}

interface NoticeProps {
  readonly machine: Machine;
  /** O que houve com ela, em destaque. */
  readonly title: string;
  /** O estado e as saídas. */
  readonly children: ReactNode;
}

/** A janela no lugar das da máquina em foco: qual é ela, o que houve e, embaixo, o resto. */
function Notice({ machine, title, children }: NoticeProps): ReactElement {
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
        <Text size="heading">{title}</Text>
        {children}
      </Stack>
    </Window>
  );
}

/**
 * A máquina em foco conectada, mas bloqueada pela sincronização (a versão do servidor de lá está
 * mudando, ou não ficou a deste app): qual máquina é, o estado da sincronização e as saídas: pedir
 * de novo e voltar para esta máquina.
 */
function Blocked({
  machine,
  onChanged,
  onHome,
}: Pick<DownProps, 'machine' | 'onChanged' | 'onHome'>): ReactElement {
  const wording = useWording();
  const remotes = useRemotes(onChanged);
  const busy = remotes.busy === machine.id;
  return (
    <Notice machine={machine} title={wording.syncTitle(machine.name)}>
      <SyncComponent machine={machine} />
      {remotes.error !== undefined && (
        <Text size="small" tone="danger">
          {remotes.error}
        </Text>
      )}
      <Stack direction="row" gap="small" wrap>
        <Button
          disabled={busy}
          icon={busy ? 'loading' : 'reload'}
          onPress={() => remotes.align(machine.id)}
          variant="primary"
        >
          {wording.retry}
        </Button>
        <Button onPress={onHome}>{wording.backHome}</Button>
      </Stack>
    </Notice>
  );
}

/**
 * A máquina em foco está sem conexão: no lugar das janelas dela, uma só, que diz qual máquina é, o
 * estado em palavras, o que fazer e o que o `ssh` disse, com as saídas: tentar de novo agora, voltar
 * para esta máquina, ou abrir as máquinas nas Configurações. Nada dela é lido enquanto isso; quando a
 * conexão volta, o trabalho dela monta de novo. Conectada mas bloqueada pela sincronização, a janela
 * diz como ela vai, com pedir de novo e voltar para esta máquina. Com ela conectada e livre, nada
 * aparece.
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
  if (machine.state === 'connected')
    return SYNC_BLOCKING.has(machine.sync?.state ?? 'current') ? (
      <Blocked machine={machine} onChanged={onChanged} onHome={onHome} />
    ) : null;
  const busy = remotes.busy === machine.id;
  return (
    <Notice machine={machine} title={wording.downTitle(machine.name)}>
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
    </Notice>
  );
}
