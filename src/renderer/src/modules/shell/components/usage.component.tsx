import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AccountUsage, QuotaWindow } from '../../../../../shared/schemas/connection.schema';
import { useWording } from '../hooks/use-wording.hook';

type Tone = 'ok' | 'warning' | 'limited' | 'unknown';

/** A cor de uma janela pelo quanto foi usado: no limite, perto dele (85%) ou tudo bem. */
function toneOf(used: number): Tone {
  if (used >= 100) return 'limited';
  return used >= 85 ? 'warning' : 'ok';
}

/** Uma janela do plano no painel: o nome, a porcentagem, a barra e quando recomeça. */
function WindowRow({ window }: { readonly window: QuotaWindow }): ReactElement {
  const text = useWording();
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Text inline size="small">
          {text.quotaWindows[window.kind]}
        </Text>
        <Spacer />
        <Text inline size="small" tone="muted">
          {`${Math.round(window.used)}%`}
        </Text>
      </Stack>
      <Meter tone={toneOf(window.used)} used={window.used} />
      {window.resetsAt && (
        <Text size="small" tone="faint">
          {text.resets(window.resetsAt)}
        </Text>
      )}
    </Stack>
  );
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
  badge,
}: {
  readonly account: AccountUsage;
  readonly badge: string | undefined;
}): ReactElement {
  const text = useWording();
  const unknown = account.status === 'unknown';
  return (
    <Popover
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
      <Stack direction="row" gap="small">
        <Brand badge={badge} name={account.provider} size="small" />
        <Text inline>{account.label}</Text>
        <Spacer />
        {account.plan && (
          <Text inline size="small" tone="faint">
            {text.plan(account.plan)}
          </Text>
        )}
      </Stack>
      {account.windows.map((window) => (
        <WindowRow key={window.kind} window={window} />
      ))}
      {unknown && (
        <Text size="small" tone="danger">
          {text.usageUnknown}
        </Text>
      )}
      {account.detail && (
        <Text size="small" tone="faint">
          {account.detail}
        </Text>
      )}
    </Popover>
  );
}

/**
 * O uso do plano de cada conta, na barra de título, perto dos controles da janela: a marca do
 * provedor (numerada, quando ele tem mais de uma conta) e as barras da janela de 5 horas e da
 * semanal, na cor do estado; passar o mouse abre os detalhes (cada janela, quanto foi usado e quando
 * recomeça).
 */
export function UsageComponent({
  accounts,
}: {
  readonly accounts: readonly AccountUsage[];
}): ReactElement {
  return (
    <Stack direction="row" gap="hair">
      {accounts.map((account) => (
        <AccountChip
          account={account}
          badge={badgeOf(account, accounts)}
          key={account.connection}
        />
      ))}
    </Stack>
  );
}
