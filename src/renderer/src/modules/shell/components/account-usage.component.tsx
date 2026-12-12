import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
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

/** Uma porcentagem usada, sem casas. */
function percentOf(used: number): string {
  return `${String(Math.round(used))}%`;
}

/**
 * Uma janela do plano no painel: o nome, a porcentagem (na largura de 100%), a barra e quando
 * recomeça.
 */
function WindowRow({ window }: { readonly window: QuotaWindow }): ReactElement {
  const text = useWording();
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Text inline size="small">
          {text.quotaWindows[window.kind]}
        </Text>
        <Spacer />
        <Text inline numeric size="small" tone="muted" widest={percentOf(100)}>
          {percentOf(window.used)}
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
 * O uso do plano de uma conta por inteiro: a marca (com o número, entre várias do provedor), o nome e
 * o plano, cada janela (quanto foi usado e quando recomeça) e, se não deu para ler, por quê. O mesmo
 * no painel da barra de título e na página Uso das configurações.
 */
export function AccountUsageComponent({
  account,
  all,
}: {
  readonly account: AccountUsage;
  /** Todas as contas, para numerar esta entre as do mesmo provedor. */
  readonly all: readonly AccountUsage[];
}): ReactElement {
  const text = useWording();
  const badge = badgeOf(account, all);
  return (
    <>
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
      {account.status === 'unknown' && (
        <Text size="small" tone="danger">
          {text.usageUnknown}
        </Text>
      )}
      {account.detail && (
        <Text size="small" tone="faint">
          {account.detail}
        </Text>
      )}
    </>
  );
}
