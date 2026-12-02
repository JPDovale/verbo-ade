import type { ReactElement } from 'react';
import { Fact } from '../../../design-system/patterns/fact.pattern';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Levels } from '../../../design-system/primitives/levels.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useWording } from '../hooks/use-wording.hook';

/** O que um sandbox (ou vários, somados) gasta agora. */
export interface Spent {
  /** A CPU, em % da máquina inteira. */
  readonly cpu: number;
  /** A memória, em bytes. */
  readonly memory: number;
  /** A memória da máquina, em bytes. */
  readonly total: number;
}

/**
 * O consumo de agora, sem texto: duas barras em pé, a da CPU (em % da máquina) e a da memória (da
 * total da máquina), cada uma na sua cor; passar o mouse mostra os números, com a legenda.
 */
export function SpentComponent({ spent }: { readonly spent: Spent }): ReactElement {
  const wording = useWording();
  const memory = spent.total === 0 ? 0 : (spent.memory / spent.total) * 100;
  return (
    <Levels
      label={wording.usage(spent.cpu, spent.memory, spent.total)}
      levels={[
        { key: 'cpu', value: spent.cpu, tone: 'info' },
        { key: 'memory', value: memory, tone: 'violet' },
      ]}
      tip={
        <>
          <Text size="small">{wording.usageTitle}</Text>
          <Fact label={wording.cpuName} leading={<Dot label={wording.cpuName} tone="info" />}>
            {wording.cpuShare(spent.cpu)}
          </Fact>
          <Fact
            label={wording.memoryName}
            leading={<Dot label={wording.memoryName} tone="violet" />}
          >
            {wording.memoryShare(spent.memory, spent.total)}
          </Fact>
        </>
      }
    />
  );
}
