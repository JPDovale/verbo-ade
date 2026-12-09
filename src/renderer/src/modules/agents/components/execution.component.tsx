import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useWording as useProjectWording } from '../../projects/hooks/use-wording.hook';
import type { AgentAccount } from '../hooks/use-account.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O que o botão mostra: a conta escolhida, ou o que falta (escolher uma, conectar uma). */
function Value({
  account,
  provider,
}: {
  readonly account: AgentAccount;
  readonly provider: string;
}): ReactElement {
  const wording = useWording();
  const chosen = account.accounts?.all.find(
    (connection) => connection.id === account.accounts?.account,
  );
  const alert = account.pending || account.missing;
  let label = chosen?.label ?? '';
  if (account.pending) label = wording.chooseAccount;
  if (account.missing) label = wording.noAccount;
  return (
    <Stack direction="row" gap="tiny">
      {chosen ? (
        <Brand name={provider} size="small" />
      ) : (
        <Icon name="test" size="small" tone={alert ? 'danger' : 'faint'} />
      )}
      <Text inline size="small" tone={alert ? 'danger' : 'muted'}>
        {label}
      </Text>
    </Stack>
  );
}

/**
 * A execução do agente para a pessoa, no cabeçalho da edição: o botão mostra a conta com que ele roda
 * nesta máquina e abre as contas do provedor do modelo, uma por linha; sem nenhuma, o caminho até as
 * conexões. Fora de um projeto (ou sem a pessoa no git), nada. A escolha grava com o salvar, junto do agente.
 */
export function ExecutionComponent({
  account,
  provider,
  onConnect,
}: {
  readonly account: AgentAccount;
  /** O provedor do modelo do rascunho. */
  readonly provider: string;
  readonly onConnect: () => void;
}): ReactElement | null {
  const wording = useWording();
  const projectWording = useProjectWording();
  const { accounts } = account;
  if (!accounts) return null;
  return (
    <Dropdown
      actions={
        account.missing
          ? [
              {
                id: 'connect',
                icon: 'connections',
                label: projectWording.connect,
                onChoose: onConnect,
              },
            ]
          : []
      }
      heading={{ title: wording.execution, hint: wording.executionHint }}
      items={accounts.all
        .filter((connection) => connection.provider === provider)
        .map((connection) => ({
          id: connection.id,
          content: (
            <Stack direction="row" gap="small">
              <Brand name={connection.provider} size="small" />
              <Text inline>{connection.label}</Text>
            </Stack>
          ),
        }))}
      label={wording.execution}
      onChoose={accounts.chooseAccount}
      selected={accounts.account ?? ''}
      value={<Value account={account} provider={provider} />}
      variant="end"
    />
  );
}
