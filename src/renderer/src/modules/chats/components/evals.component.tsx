import { useState, type ReactElement } from 'react';
import { Card } from '../../../design-system/primitives/card.primitive';
import { CheckLine } from '../../../design-system/primitives/check-line.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Proportion } from '../../../design-system/primitives/proportion.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent, EvalResult } from '../../../../../shared/schemas/chat.schema';
import { useRunOpener } from '../hooks/use-run-opener.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';

type EvalsEvent = Extract<ChatEvent, { type: 'evals' }>;

/** A linha de baixo de um eval: numa falha, por quê; senão, o que ele é (uma bateria ou um script). */
function detailOf(result: EvalResult, wording: Wording): string {
  if (!result.passed) return result.error ?? wording.evalFailed(result.code);
  return result.run === undefined ? wording.evalScript : wording.evalSuite;
}

/**
 * Um eval: o selo, o nome e o que ele é ou por que falhou. Uma bateria abre, numa janela ao lado, a
 * execução dos testes em que rodou, com a saída inteira; um script com saída a mostra embaixo dele.
 */
function Result({ result }: { readonly result: EvalResult }): ReactElement {
  const wording = useWording();
  const { open: openRun } = useRunOpener();
  const [open, setOpen] = useState(false);
  const detail = detailOf(result, wording);
  const { run } = result;
  if (run !== undefined && openRun !== undefined)
    return (
      <CheckLine
        detail={detail}
        hint={wording.evalOpenRun}
        name={result.name}
        onPress={() => openRun(run.id, run.project)}
        passed={result.passed}
      />
    );
  if (result.output.trim() === '')
    return <CheckLine detail={detail} name={result.name} passed={result.passed} />;
  return (
    <CheckLine
      detail={detail}
      hint={open ? wording.evalHideOutput : wording.evalShowOutput}
      name={result.name}
      onPress={() => setOpen(!open)}
      open={open}
      passed={result.passed}
    >
      <Output text={result.output} />
    </CheckLine>
  );
}

/**
 * Uma rodada dos evals do agente no meio da conversa, num quadro: em cima, qual rodada (de quantas),
 * se todos passaram e a barra do placar, um pedaço por eval na cor de como ele terminou; embaixo,
 * cada eval numa linha, com o selo de como terminou.
 */
export function EvalsComponent({ event }: { readonly event: EvalsEvent }): ReactElement {
  const wording = useWording();
  const clean = event.results.every((result) => result.passed);
  const score = clean ? wording.evalsAllPassed : wording.evalsSomeFailed;
  return (
    <Card>
      <Row>
        <Icon name="lab" size="small" tone={clean ? 'positive' : 'danger'} />
        <Text inline size="small">
          {wording.evalsRound(event.round, event.of)}
        </Text>
        <Spacer />
        <Text inline size="small" tone={clean ? 'positive' : 'danger'}>
          {score}
        </Text>
        <Proportion
          label={score}
          parts={event.results.map((result) => ({
            value: 1,
            tone: result.passed ? 'positive' : 'danger',
          }))}
        />
      </Row>
      {event.results.map((result) => (
        <Result key={result.name} result={result} />
      ))}
    </Card>
  );
}
