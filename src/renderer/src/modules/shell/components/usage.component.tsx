import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import type { AccountUsage } from '../../../../../shared/schemas/connection.schema';
import { AccountUsageComponent } from './account-usage.component';
import { useWording } from '../hooks/use-wording.hook';

type Tone = 'ok' | 'warning' | 'limited' | 'unknown';

/** A cor de uma janela pelo quanto foi usado: no limite, perto dele (85%) ou tudo bem. */
function toneOf(used: number): Tone {
  if (used >= 100) return 'limited';
  return used >= 85 ? 'warning' : 'ok';
}

/** O número da conta entre as do mesmo provedor, quando ele tem mais de uma (nenhum, com uma só). */
function badgeOf(account: AccountUsage, all: readonly AccountUsage[]): string | undefined {
  const same = all.filter((item) => item.provider === account.provider);
  return same.length > 1 ? String(same.indexOf(account) + 1) : undefined;
}

/**
 * O uso de uma conta: a marca (com o número, entre várias do provedor) e as barras das duas primeiras
 * janelas; ao passar o mouse, os detalhes.
 */
function AccountChip({
  account,
  all,
}: {
  readonly account: AccountUsage;
  readonly all: readonly AccountUsage[];
}): ReactElement {
  const badge = badgeOf(account, all);
  const text = useWording();
  const unknown = account.status === 'unknown';
  return (
    <Popover
      align="left"
      label={text.usageOf(account.label)}
      trigger={
        <>
          <Brand badge={badge} name={account.provider} size="small" />
          <Stack gap="hair">
            {account.windows.slice(0, 2).map((window) => (
              <Meter
                key={window.kind}
                size="mini"
                tone={unknown ? 'unknown' : toneOf(window.used)}
                used={window.used}
              />
            ))}
          </Stack>
        </>
      }
    >
      <AccountUsageComponent account={account} all={all} />
    </Popover>
  );
}

/**
 * O uso do plano de cada conta, no canto esquerdo da barra de status: a marca do provedor (numerada,
 * quando ele tem mais de uma conta) e as barras da janela de 5 horas e da semanal, na cor do estado;
 * passar o mouse abre os detalhes em cima, a partir da borda esquerda do botão (cada janela, quanto
 * foi usado e quando recomeça).
 */
export function UsageComponent({
  accounts,
}: {
  readonly accounts: readonly AccountUsage[];
}): ReactElement {
  return (
    <Stack direction="row" gap="hair">
      {accounts.map((account) => (
        <AccountChip account={account} all={accounts} key={account.connection} />
      ))}
    </Stack>
  );
}
