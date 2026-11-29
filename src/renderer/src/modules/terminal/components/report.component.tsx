import { useState, type ReactElement } from 'react';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Tab } from '../../../design-system/primitives/tab.primitive';
import { useWording } from '../hooks/use-wording.hook';
import { FrameComponent } from './frame.component';
import { OutputComponent } from './output.component';

/**
 * A saída de uma execução de testes numa seção ao lado do conteúdo, num terminal: as abas são o
 * início e cada bateria; uma bateria abre a saída da execução na parte dela.
 */
export function ReportComponent({
  run,
  suites,
  suite,
  onHide,
}: {
  readonly run: string;
  readonly suites: readonly string[];
  /** A bateria em que abrir (sem ela, a saída do começo). */
  readonly suite?: string | undefined;
  readonly onHide: () => void;
}): ReactElement {
  const wording = useWording();
  const [chosen, setChosen] = useState(suite);
  const label = wording.report(run);
  return (
    <FrameComponent
      label={label}
      onHide={onHide}
      tabs={
        <Strip variant="tabs">
          <Tab
            active={chosen === undefined}
            icon="logs"
            label={wording.whole}
            onPress={() => setChosen(undefined)}
          />
          {suites.map((id) => (
            <Tab
              active={chosen === id}
              icon="lab"
              key={id}
              label={id}
              onPress={() => setChosen(id)}
            />
          ))}
        </Strip>
      }
    >
      <OutputComponent
        key={chosen ?? ''}
        label={wording.reportOutput}
        // As baterias se anunciam assim na saída.
        mark={chosen === undefined ? undefined : `▸ ${chosen}: `}
        source={{ run }}
      />
    </FrameComponent>
  );
}
