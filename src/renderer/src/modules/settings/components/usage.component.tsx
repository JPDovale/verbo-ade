import { useState, type ReactElement } from 'react';
import { Chart } from '../../../design-system/patterns/chart.pattern';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Lines } from '../../../design-system/primitives/lines.primitive';
import { Pill } from '../../../design-system/primitives/pill.primitive';
import type { ChartTone } from '../../../design-system/primitives/proportion.primitive';
import { Ranking } from '../../../design-system/primitives/ranking.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AccountUsage } from '../../../../../shared/schemas/connection.schema';
import type {
  TokenCount,
  TokensSlice,
  TokensSummary,
} from '../../../../../shared/schemas/tokens.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { AccountUsageComponent } from '../../shell/components/account-usage.component';
import { useUsage } from '../../shell/hooks/use-usage.hook';
import { useTokens } from '../hooks/use-tokens.hook';
import { useWording } from '../hooks/use-wording.hook';

/** Os períodos que a página oferece, em dias. */
const PERIODS = [7, 30, 90] as const;

type Period = (typeof PERIODS)[number];

/** As cores das contas, na ordem delas (da que mais gastou): a mesma na linha e na barra. */
const ACCOUNT_TONES = ['info', 'amber', 'violet', 'positive', 'accent', 'danger'] as const;

type AccountTone = (typeof ACCOUNT_TONES)[number] | 'idle';

/** A cor das barras de agentes, modelos e projetos (uma só: a barra é o total). */
const SLICE_TONE: ChartTone = 'accent';

/** Os tokens de uma fatia: a entrada inteira (com o cache) mais a saída. */
function totalOf(tokens: TokenCount): number {
  return tokens.input + tokens.output;
}

/**
 * O dia `AAAA-MM-DD` à meia-noite daqui: uma data com hora e sem fuso é lida no fuso local (só a
 * data seria UTC, e o dia andaria para trás).
 */
function dayAt(day: string): number {
  return Date.parse(`${day}T00:00:00`);
}

/** O nome de uma fatia, e o de uma sem dono (de chave vazia). */
function named(none: string): (slice: TokensSlice) => string {
  return (slice) => slice.label || none;
}

/** O detalhe de uma fatia ao passar o mouse: o nome, a entrada, o cache lido e escrito e a saída. */
function SliceTip({
  name,
  tokens,
}: {
  readonly name: string;
  readonly tokens: TokenCount;
}): ReactElement {
  const { usage } = useWording();
  const formats = useFormats();
  return (
    <>
      <Text size="small">{name}</Text>
      <Fact label={usage.input}>{formats.number(tokens.input)}</Fact>
      <Fact label={usage.cacheRead}>{formats.number(tokens.cacheRead)}</Fact>
      <Fact label={usage.cacheWrite}>{formats.number(tokens.cacheWrite)}</Fact>
      <Fact label={usage.output}>{formats.number(tokens.output)}</Fact>
    </>
  );
}

/**
 * Barras na mesma escala, uma por fatia, em colunas alinhadas (o nome, a barra e o total); passar o
 * mouse mostra a entrada, o cache e a saída. Sem fatias, nada.
 */
function Slices({
  title,
  slices,
  nameOf,
  toneOf,
}: {
  readonly title: string;
  readonly slices: readonly TokensSlice[];
  /** O nome de uma fatia (a sem dono, de chave vazia, ganha um nome). */
  readonly nameOf: (slice: TokensSlice) => string;
  readonly toneOf: (slice: TokensSlice) => ChartTone;
}): ReactElement | null {
  const { usage } = useWording();
  const formats = useFormats();
  if (slices.length === 0) return null;
  return (
    <Chart title={title}>
      <Ranking
        label={title}
        rows={slices.map((slice) => {
          const name = nameOf(slice);
          const total = totalOf(slice.tokens);
          return {
            key: slice.key,
            name,
            value: formats.tokens(total),
            label: `${name}: ${usage.total(formats.number(total))}`,
            parts: [{ value: total, tone: toneOf(slice) }],
            tip: <SliceTip name={name} tokens={slice.tokens} />,
          };
        })}
      />
    </Chart>
  );
}

/**
 * Os tokens por dia, uma linha por conta (na cor dela, a mesma das barras por conta); passar o mouse
 * num dia mostra o total de cada conta nele.
 */
function PerDay({
  summary,
  toneOf,
}: {
  readonly summary: TokensSummary;
  readonly toneOf: (key: string) => AccountTone;
}): ReactElement {
  const { usage } = useWording();
  const formats = useFormats();
  const { accounts, days } = summary;
  const series = accounts.map((account) => ({
    key: account.key,
    tone: toneOf(account.key),
    values: days.map(({ accounts: spent }) => {
      const found = spent.find((one) => one.key === account.key);
      return found ? totalOf(found.tokens) : 0;
    }),
  }));
  const peak = Math.max(0, ...series.flatMap(({ values }) => values));
  return (
    <Chart title={usage.perDay}>
      <Lines
        label={usage.perDay}
        points={days.map(({ day }, index) => {
          const when = formats.day(dayAt(day));
          const spent = accounts.map((account, at) => ({
            account,
            total: series[at]?.values[index] ?? 0,
          }));
          return {
            key: day,
            label: `${when}: ${spent.map(({ account, total }) => `${account.label} ${formats.tokens(total)}`).join(', ')}`,
            tip: (
              <>
                <Text size="small">{when}</Text>
                {spent.map(({ account, total }) => (
                  <Fact
                    key={account.key}
                    label={account.label}
                    leading={<Dot label={account.label} tone={toneOf(account.key)} />}
                  >
                    {formats.tokens(total)}
                  </Fact>
                ))}
              </>
            ),
          };
        })}
        series={series}
        top={formats.tokens(peak)}
      />
    </Chart>
  );
}

/** Os gráficos dos tokens do período: por dia e por conta, agente, modelo e projeto. */
function Tokens({ summary }: { readonly summary: TokensSummary }): ReactElement {
  const { usage } = useWording();
  if (totalOf(summary.total) === 0)
    return (
      <Text size="small" tone="faint">
        {usage.empty}
      </Text>
    );
  const order = summary.accounts.map(({ key }) => key);
  const toneOf = (key: string): AccountTone => ACCOUNT_TONES[order.indexOf(key)] ?? 'idle';
  return (
    <>
      <PerDay summary={summary} toneOf={toneOf} />
      <Slices
        nameOf={(slice) => slice.label || slice.key}
        slices={summary.accounts}
        title={usage.byAccount}
        toneOf={(slice) => toneOf(slice.key)}
      />
      <Slices
        nameOf={named(usage.noAgent)}
        slices={summary.agents}
        title={usage.byAgent}
        toneOf={() => SLICE_TONE}
      />
      <Slices
        nameOf={named(usage.noModel)}
        slices={summary.models}
        title={usage.byModel}
        toneOf={() => SLICE_TONE}
      />
      <Slices
        nameOf={named(usage.noProject)}
        slices={summary.projects}
        title={usage.byProject}
        toneOf={() => SLICE_TONE}
      />
    </>
  );
}

/** O plano de cada conta conectada, como o painel da barra de título o mostra. */
function Plans({ accounts }: { readonly accounts: readonly AccountUsage[] }): ReactElement {
  const { usage } = useWording();
  return (
    <Stack align="stretch" gap="medium">
      <Text size="heading">{usage.plans}</Text>
      {accounts.length === 0 && (
        <Text size="small" tone="faint">
          {usage.noPlans}
        </Text>
      )}
      {accounts.map((account) => (
        <Stack align="stretch" gap="small" key={account.connection}>
          <AccountUsageComponent account={account} all={accounts} />
        </Stack>
      ))}
    </Stack>
  );
}

/**
 * A página Uso das configurações: o plano de cada conta (o mesmo do painel da barra de título) e os
 * tokens que esta máquina gastou no período escolhido (7, 30 ou 90 dias): uma linha por conta ao
 * longo dos dias e as barras por conta, agente, modelo e projeto, com os números ao passar o mouse.
 * Os tokens se atualizam sozinhos a cada turno que termina.
 */
export function UsageComponent(): ReactElement {
  const { usage } = useWording();
  const formats = useFormats();
  const { accounts } = useUsage();
  const [period, setPeriod] = useState<Period>(30);
  const state = useTokens(period);
  return (
    <Stack align="stretch" gap="large">
      <Plans accounts={accounts} />
      <Stack align="stretch" gap="medium">
        <Stack align="center" direction="row" gap="small">
          <Text inline size="heading">
            {usage.tokens}
          </Text>
          <Spacer />
          {PERIODS.map((days) => (
            <Pill
              key={days}
              label={usage.lastDays(formats.number(days))}
              onPress={() => setPeriod(days)}
              pressed={period === days}
            />
          ))}
        </Stack>
        {state.status === 'loading' && (
          <Text size="small" tone="faint">
            {usage.loading}
          </Text>
        )}
        {state.status === 'failed' && (
          <Text size="small" tone="danger">
            {state.error.message}
          </Text>
        )}
        {state.status === 'ready' && <Tokens summary={state.summary} />}
      </Stack>
    </Stack>
  );
}
