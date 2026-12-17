import { useState, type ReactElement } from 'react';
import type { SyncState } from '../../../../../shared/schemas/remote.schema';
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
import { CommandComponent } from './command.component';
import { SyncComponent } from './sync.component';

export interface RemoteProps {
  readonly machine: Machine;
  readonly remotes: Remotes;
  /** A versão do servidor desta máquina (a local), para dizer quando o de uma remota é de outra. */
  readonly version?: string | undefined;
  /** Confere a chave desta máquina (numa remota cuja chave não é conhecida, ou mudou). */
  readonly onCheck?: ((machine: Machine) => void) | undefined;
}

/** Os estados da sincronização em que a versão de lá só muda à mão: vale o aviso de versão. */
const BY_HAND: ReadonlySet<SyncState> = new Set(['manual', 'unavailable']);

/** A versão de lá só muda à mão: sem a sincronização, ou num estado dela que não a muda. */
function byHand(machine: Machine): boolean {
  return machine.sync === undefined || BY_HAND.has(machine.sync.state);
}

/**
 * O aviso de uma remota conectada cujo servidor é de outra versão que a deste app (a de quem
 * sincroniza; sem a sincronização, a do servidor desta máquina): as duas versões e como atualizar o
 * de lá (os mesmos comandos da instalação). Só quando a versão de lá não muda pela interface (um
 * servidor sem a sincronização, o de um app, ou uma interface de desenvolvimento).
 */
function Outdated({
  machine,
  version,
}: Pick<RemoteProps, 'machine' | 'version'>): ReactElement | null {
  const wording = useWording();
  const there = machine.server?.version;
  const here = machine.sync?.version ?? version;
  const behind =
    !machine.local && machine.state === 'connected' && there !== undefined && here !== undefined;
  if (!behind || !byHand(machine) || there === here) return null;
  return (
    <Row>
      <Stack align="stretch" fill gap="tiny">
        <Text size="small" tone="muted">
          {wording.outdated(there, here)}
        </Text>
        <CommandComponent text={wording.install} />
      </Stack>
    </Row>
  );
}

/**
 * Como o servidor de uma remota conectada está com a versão deste app, numa linha embaixo: em dia,
 * mudando de versão, ou a falha, com o botão de pedir de novo; ou o motivo de não sincronizar.
 */
function Sync({ machine, remotes }: Pick<RemoteProps, 'machine' | 'remotes'>): ReactElement | null {
  const wording = useWording();
  const sync = machine.sync;
  if (machine.local || machine.state !== 'connected' || sync === undefined) return null;
  if (sync.state === 'manual') return null;
  const busy = remotes.busy === machine.id;
  return (
    <Row>
      <SyncComponent machine={machine} />
      {sync.state === 'failed' && (
        <Button
          disabled={busy}
          icon={busy ? 'loading' : 'reload'}
          onPress={() => remotes.align(machine.id)}
        >
          {wording.retry}
        </Button>
      )}
    </Row>
  );
}

/**
 * A linha curta embaixo do nome: esta máquina, ou o estado da conexão numa palavra; conectada, também
 * a versão do servidor de lá.
 */
function Status({ machine }: Pick<RemoteProps, 'machine'>): ReactElement {
  const wording = useWording();
  const signal = useSignal()(machine.state);
  return (
    <Stack direction="row" gap="small">
      <Text inline size="small" tone="faint">
        {machine.local ? wording.thisMachine : signal.label}
      </Text>
      {machine.state === 'connected' && machine.server !== null && (
        <Text inline size="small" tone="faint">
          {wording.serverVersion(machine.server.version)}
        </Text>
      )}
    </Stack>
  );
}

/**
 * Sem conexão: o que fazer e o que o `ssh` disse, numa linha própria, na largura toda. Ao lado dos
 * botões, numa janela estreita, o texto ficaria espremido numa palavra por linha.
 */
function Advice({ machine }: Pick<RemoteProps, 'machine'>): ReactElement | null {
  const wording = useWording();
  if (machine.state === 'connected') return null;
  return (
    <Row>
      <Stack align="stretch" fill gap="hair">
        <Text size="small" tone="muted">
          {wording.advice[machine.state]}
        </Text>
        {machine.error !== null && (
          <Text mono size="small" tone="faint">
            {machine.error}
          </Text>
        )}
      </Stack>
    </Row>
  );
}

/**
 * Uma máquina na lista das Configurações: o ponto do estado, o nome, o endereço (nas remotas) e,
 * embaixo, o estado numa palavra (conectada, com a versão do servidor de lá). Sem conexão, uma linha
 * embaixo diz o que fazer e o que o `ssh` disse. Uma remota tem as ações à direita: reconectar e
 * remover, este com a confirmação logo abaixo; com a chave por conferir, também o botão que abre a
 * conferência. Conectada com o servidor de outra versão que o desta máquina, outra linha diz as duas
 * e como atualizar. Esta máquina não tem ação nenhuma. Tudo o que é de uma máquina fica junto, num
 * bloco só do cartão (o fio separa uma máquina da outra, não as linhas dela).
 */
export function RemoteComponent({ machine, remotes, version, onCheck }: RemoteProps): ReactElement {
  const wording = useWording();
  const signal = useSignal()(machine.state);
  const [asking, setAsking] = useState(false);
  const busy = remotes.busy === machine.id;
  return (
    <Stack align="stretch" gap="none">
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
          <Status machine={machine} />
        </Stack>
        {!machine.local && !asking && (
          <>
            {machine.state === 'untrusted' && onCheck !== undefined && (
              <Button disabled={busy} onPress={() => onCheck(machine)}>
                {wording.checkKey}
              </Button>
            )}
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
      <Advice machine={machine} />
      <Outdated machine={machine} version={version} />
      <Sync machine={machine} remotes={remotes} />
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
    </Stack>
  );
}
