import type { ReactElement } from 'react';
import type { MetricsSummary } from '../../../../../shared/schemas/metrics.schema';
import { Chart } from '../../../design-system/patterns/chart.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { useWording } from '../hooks/use-wording.hook';
import { TaskComponent } from './task.component';

/** O histórico das tarefas, da mais nova à mais velha, uma página de cada vez. */
export function MetricsHistoryComponent({
  history,
  onMore,
}: {
  readonly history: MetricsSummary['history'];
  /** Pede mais uma página. */
  readonly onMore: () => void;
}): ReactElement {
  const { metrics } = useWording();
  return (
    <Chart title={metrics.history}>
      {history.tasks.map((task) => (
        <TaskComponent key={task.taskId} longest={history.longest} task={task} />
      ))}
      {history.tasks.length < history.total && (
        <Stack align="start">
          <Button onPress={onMore} variant="quiet">
            {metrics.more}
          </Button>
        </Stack>
      )}
    </Chart>
  );
}
