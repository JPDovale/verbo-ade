import type { ReactElement } from 'react';
import { Proportion } from '../../../design-system/primitives/proportion.primitive';
import { ScoreLine } from '../../../design-system/primitives/score-line.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useRunOpener } from '../hooks/use-run-opener.hook';
import { useWording } from '../hooks/use-wording.hook';

type EvalsEvent = Extract<ChatEvent, { type: 'evals' }>;

/**
 * Uma rodada dos evals do agente no meio da conversa, num quadro só: qual rodada (de quantas), se
 * todos passaram e a barra do placar, um pedaço por eval na cor de como ele terminou. Pressionado,
 * abre numa janela ao lado a execução dos testes em que as baterias rodaram (sem ela, os testes do
 * projeto), com cada eval e a saída inteira.
 */
export function EvalsComponent({ event }: { readonly event: EvalsEvent }): ReactElement {
  const wording = useWording();
  const { open } = useRunOpener();
  const clean = event.results.every((result) => result.passed);
  const verdict = clean ? wording.evalsAllPassed : wording.evalsSomeFailed;
  const run = event.results.find((result) => result.run !== undefined)?.run;
  return (
    <ScoreLine
      hint={wording.evalOpenRun}
      onPress={open === undefined ? undefined : () => open(run)}
      passed={clean}
      title={wording.evalsRound(event.round, event.of)}
      verdict={verdict}
    >
      <Proportion
        label={verdict}
        parts={event.results.map((result) => ({
          value: 1,
          tone: result.passed ? 'positive' : 'danger',
        }))}
      />
    </ScoreLine>
  );
}
