import type { ReactElement } from 'react';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { Chart } from '../../../design-system/patterns/chart.pattern';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Calendar } from '../../../design-system/primitives/calendar.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useVerdicts } from '../hooks/use-verdicts.hook';
import { useWording } from '../hooks/use-wording.hook';

type Day = MetricsSummary['days'][number];

/** O que aparece ao passar o mouse num dia: a data, quantas tarefas e quantas de cada desfecho. */
function Tip({ day, total }: { readonly day: Day; readonly total: string }): ReactElement {
  const verdicts = useVerdicts();
  const formats = useFormats();
  return (
    <>
      <Text size="small">{formats.day(day.at)}</Text>
      <Text size="small" tone="faint">
        {total}
      </Text>
      {day.verdicts.map(({ verdict, count }) => (
        <Fact
          key={verdict}
          label={verdicts.label(verdict)}
          leading={<Dot label={verdicts.label(verdict)} tone={verdicts.tone(verdict)} />}
        >
          {formats.number(count)}
        </Fact>
      ))}
    </>
  );
}

/** Quantas tarefas começaram em cada dia das últimas semanas, num calendário de atividade. */
export function MetricsActivityComponent({
  days,
}: {
  readonly days: MetricsSummary['days'];
}): ReactElement {
  const { metrics } = useWording();
  const formats = useFormats();
  const [first, final] = [days[0], days.at(-1)];
  return (
    <Chart title={metrics.perDay}>
      <Calendar
        days={days.map((day) => {
          const total = metrics.taskCount(day.total, formats.number(day.total));
          return {
            key: day.day,
            level: day.level,
            label: `${formats.day(day.at)}: ${total}`,
            tip: <Tip day={day} total={total} />,
          };
        })}
        end={final && formats.month(final.at)}
        label={metrics.perDay}
        start={first && formats.month(first.at)}
      />
    </Chart>
  );
}
