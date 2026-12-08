import { useState, type ReactElement, type ReactNode } from 'react';
import { useRuntimeLabel } from '../../agents/hooks/use-runtime-label.hook';
import { PullsComponent } from '../../triggers/components/pulls.component';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useBranches } from '../hooks/use-branches.hook';
import { useFolders } from '../hooks/use-folders.hook';
import type { AgentSeat, Seats } from '../hooks/use-seats.hook';
import { useWording } from '../hooks/use-wording.hook';
import { BaseComponent } from './base.component';
import { FoldersComponent } from './folders.component';

/** A escolha da conta de um agente: as contas do provedor dele, a escolhida marcada. */
function Picker({
  entry,
  accounts,
  onPick,
}: {
  readonly entry: AgentSeat;
  readonly accounts: readonly Connection[];
  readonly onPick: (connection: string) => void;
}): ReactElement {
  const wording = useWording();
  const { nameOf } = useRuntimeLabel();
  const chosen = entry.seat.status === 'ready' ? entry.seat.connection : '';
  const label = accounts.find((account) => account.id === chosen)?.label ?? '—';
  return (
    <Dropdown
      heading={{ title: wording.account, hint: wording.pendingHint(nameOf(entry.provider)) }}
      items={accounts.map((account) => ({ id: account.id, content: account.label }))}
      label={wording.account}
      onChoose={onPick}
      selected={chosen}
      value={label}
    />
  );
}

/** O que falta ou o que vale para a conta do agente, embaixo do nome dele. */
function Note({
  entry,
  accounts,
  onConnect,
}: {
  readonly entry: AgentSeat;
  readonly accounts: readonly Connection[];
  readonly onConnect: () => void;
}): ReactElement | null {
  const wording = useWording();
  const { nameOf } = useRuntimeLabel();
  const [only] = accounts;
  if (entry.seat.status === 'pending')
    return (
      <Text size="small" tone="danger">
        {wording.pending}
      </Text>
    );
  if (entry.seat.status === 'ready')
    return accounts.length === 1 && only ? (
      <Text size="small" tone="faint">
        {wording.onlyAccount(only.label)}
      </Text>
    ) : null;
  return (
    <Stack direction="row" gap="small">
      <Text size="small" tone="danger">
        {wording.noAccount(nameOf(entry.provider))}
      </Text>
      <Button onPress={() => onConnect()} variant="secondary">
        {wording.connect}
      </Button>
    </Stack>
  );
}

/** Um agente: o rosto, o nome, o provedor com que roda para a pessoa e a conta dele. */
function SeatRow({
  entry,
  connections,
  person,
  onPick,
  onConnect,
}: {
  readonly entry: AgentSeat;
  readonly connections: readonly Connection[];
  readonly person: boolean;
  readonly onPick: (connection: string) => void;
  readonly onConnect: () => void;
}): ReactElement {
  const { agent, provider } = entry;
  const accounts = connections.filter((connection) => connection.provider === provider);
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Avatar
          color={agent.avatar?.color ?? 'yellow'}
          seed={agent.slug}
          icon={agent.avatar?.icon}
          size="small"
        />
        <Text inline>{agent.name}</Text>
        <Spacer />
        <Brand name={provider} size="small" />
      </Stack>
      {person && accounts.length > 1 && (
        <Picker accounts={accounts} entry={entry} onPick={onPick} />
      )}
      <Note accounts={accounts} entry={entry} onConnect={onConnect} />
    </Stack>
  );
}

export interface MineWindowProps {
  /** A raiz do projeto (a branch base é dele). */
  readonly project: string;
  /** Os agentes do projeto. */
  readonly agents: readonly Agent[];
  /** A conta de cada agente e o arquivo da pessoa no projeto (os mesmos da barra, que marca os pendentes). */
  readonly seats: Seats;
  /** Os botões do canto do cabeçalho (maximizar, fechar). */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
  /** Leva às conexões das configurações. */
  readonly onConnect: () => void;
  /** Abre o chat de uma execução da revisão dos pull requests. */
  readonly onOpen: (chat: string, project: string) => void;
}

/**
 * As configurações do projeto, numa janela: a branch base e as pastas do contexto (do time todo), para a pessoa, cada
 * agente com o provedor com que roda para ela e a conta, e a revisão dos pull requests (o agente que
 * revisa a fila deles, um de cada vez). Com mais de uma conta do provedor, um seletor escolhe qual (gravada em
 * `.verbo/people/<pessoa>.yaml`); enquanto ninguém escolhe, o agente fica pendente e não roda.
 */
export function MineWindowComponent({
  project,
  agents,
  seats,
  close,
  moves,
  onConnect,
  onOpen,
}: MineWindowProps): ReactElement {
  const wording = useWording();
  const branches = useBranches(project);
  const folders = useFolders(project);
  const { mine, connections } = seats;
  const [error, setError] = useState<string | undefined>();
  const person = mine.state.status === 'ready' ? mine.state.person : undefined;
  const pick = (agent: string, connection: string): void =>
    void mine.pick(agent, connection).then((failure) => setError(failure?.message));
  return (
    <Window
      header={
        <>
          <Icon name="settings" size="small" tone="faint" />
          <Text inline>{wording.projectSettings}</Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      <Stack align="stretch" gap="small">
        <BaseComponent branches={branches} />
        <FoldersComponent folders={folders} />
        <Text size="small" tone="muted">
          {wording.yourSettingsHint}
        </Text>
        <Text size="small" tone="faint">
          {person ? wording.whoYouAre(person) : wording.noPersonHint}
        </Text>
        {error !== undefined && (
          <Text size="small" tone="danger">
            {error}
          </Text>
        )}
        {agents.length === 0 && (
          <Text size="small" tone="faint">
            {wording.noAgents}
          </Text>
        )}
        {seats.all.map((entry) => (
          <SeatRow
            connections={connections}
            entry={entry}
            key={entry.agent.slug}
            onConnect={onConnect}
            onPick={(connection) => pick(entry.agent.slug, connection)}
            person={Boolean(person)}
          />
        ))}
        <PullsComponent agents={agents} onOpen={onOpen} project={project} />
      </Stack>
    </Window>
  );
}
