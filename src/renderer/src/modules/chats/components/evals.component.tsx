import { useState, type ReactElement } from 'react';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Divider } from '../../../design-system/primitives/divider.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent, EvalResult } from '../../../../../shared/schemas/chat.schema';
import { useWording } from '../hooks/use-wording.hook';

type EvalsEvent = Extract<ChatEvent, { type: 'evals' }>;

/** A linha de um eval: o visto ou o x, o nome e, se falhou, por quê. */
function Summary({ result }: { readonly result: EvalResult }): ReactElement {
  const wording = useWording();
  const why = result.error ?? wording.evalFailed(result.code);
  return (
    <Stack direction="row" gap="small">
      <Icon
        name={result.passed ? 'ok' : 'close'}
        size="small"
        tone={result.passed ? 'positive' : 'danger'}
      />
      <Text inline size="small">
        {result.name}
      </Text>
      {!result.passed && (
        <Text inline size="small" tone="danger">
          {why}
        </Text>
      )}
    </Stack>
  );
}

/** Um eval: a linha e, com saída, ela se abre para mostrá-la. */
function Result({ result }: { readonly result: EvalResult }): ReactElement {
  const [open, setOpen] = useState(false);
  if (result.output.trim() === '') return <Summary result={result} />;
  return (
    <Disclosure
      label={result.name}
      onToggle={() => setOpen(!open)}
      open={open}
      summary={<Summary result={result} />}
    >
      <Output text={result.output} />
    </Disclosure>
  );
}

/**
 * Uma rodada dos evals do agente no meio da conversa: a marca (qual rodada, de quantas) e cada eval,
 * com o visto ou o motivo da falha; a saída de cada um se abre embaixo dele.
 */
export function EvalsComponent({ event }: { readonly event: EvalsEvent }): ReactElement {
  const wording = useWording();
  return (
    <Stack align="stretch" gap="tiny">
      <Divider>{wording.evalsRound(event.round, event.of)}</Divider>
      {event.results.map((result) => (
        <Result key={result.name} result={result} />
      ))}
    </Stack>
  );
}
