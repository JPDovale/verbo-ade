import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Choice } from '../../../design-system/primitives/choice.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { Agent, AgentEval } from '../../../../../shared/schemas/agent.schema';
import { useEvals, type Evals } from '../hooks/use-evals.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O texto com que um script novo começa: o shell, parando no primeiro erro. */
const STARTER = '#!/bin/sh\nset -e\n\n';

/** As rodadas que dá para escolher. */
const ROUNDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Um eval da lista: o nome, o que ele roda, o botão de tirar e, num script, o texto dele, que se abre. */
function Entry({
  check,
  evals,
}: {
  readonly check: AgentEval;
  readonly evals: Evals;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  const file = check.script?.slice('evals/'.length);
  const summary = (
    <Row>
      <Text inline size="small">
        {check.name}
      </Text>
      <Text inline size="small" tone="faint">
        {check.script ?? `${wording.suite}: ${check.suite ?? ''}`}
      </Text>
    </Row>
  );
  return (
    <Stack direction="row" gap="tiny">
      <Stack align="stretch" fill>
        {file === undefined ? (
          summary
        ) : (
          <Disclosure
            label={check.name}
            onToggle={() => setOpen(!open)}
            open={open}
            summary={summary}
          >
            <TextArea
              label={wording.scriptText}
              onChange={(text) => evals.editScript(file, text)}
              value={evals.draft.scripts[file] ?? ''}
              variant="code"
            />
          </Disclosure>
        )}
      </Stack>
      <IconButton
        icon="remove"
        label={wording.removeEval(check.name)}
        onPress={() => evals.remove(check.name)}
        shape="small"
        tone="danger"
      />
    </Stack>
  );
}

/** O formulário de um eval novo: o nome e um script (com o texto) ou uma bateria dos testes. */
function Adder({ evals }: { readonly evals: Evals }): ReactElement {
  const wording = useWording();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'script' | 'suite'>('script');
  const [text, setText] = useState(STARTER);
  const [suite, setSuite] = useState('');
  const ready = name.trim() !== '' && (kind === 'script' || suite.trim() !== '');
  const add = (): void => {
    if (!ready) return;
    evals.add(kind === 'script' ? { kind, name, text } : { kind, name, suite });
    setName('');
    setText(STARTER);
    setSuite('');
  };
  return (
    <Stack align="stretch" gap="small">
      <Stack direction="row" gap="small">
        <TextField label={wording.evalName} onChange={setName} value={name} />
        <Choice
          label={wording.script}
          onPress={() => setKind('script')}
          pressed={kind === 'script'}
        >
          {wording.script}
        </Choice>
        <Choice label={wording.suite} onPress={() => setKind('suite')} pressed={kind === 'suite'}>
          {wording.suite}
        </Choice>
      </Stack>
      {kind === 'script' ? (
        <TextArea label={wording.scriptText} onChange={setText} value={text} variant="code" />
      ) : (
        <TextField label={wording.suiteId} onChange={setSuite} onSubmit={add} value={suite} />
      )}
      <Stack direction="row" gap="small">
        <Button disabled={!ready} icon="add" onPress={add}>
          {wording.addEval}
        </Button>
      </Stack>
    </Stack>
  );
}

/** As rodadas de trabalho do agente: quantas, e a escolha de 1 a 10. */
function Rounds({ evals }: { readonly evals: Evals }): ReactElement {
  const wording = useWording();
  return (
    <Stack align="stretch" gap="tiny">
      <Text size="small" tone="muted">
        {wording.attempts(evals.draft.attempts)}
      </Text>
      <Stack direction="row" gap="tiny" wrap>
        {ROUNDS.map((count) => (
          <Choice
            key={count}
            label={wording.attempts(count)}
            onPress={() => evals.setAttempts(count)}
            pressed={evals.draft.attempts === count}
          >
            {String(count)}
          </Choice>
        ))}
      </Stack>
    </Stack>
  );
}

/**
 * Os evals de um agente, na janela dele: o que eles são, as rodadas de trabalho, a lista (cada script
 * se abre para editar) e o formulário de um novo; salvar grava o `agent.md` e a pasta `evals/` dele,
 * versionados com o agente.
 */
export function EvalsComponent({
  agent,
  project,
  onSave,
}: {
  readonly agent: Agent;
  readonly project: string | undefined;
  /** Grava o agente com os scripts: o erro, se não deu (`null`, se deu). */
  readonly onSave: (agent: Agent, scripts: Record<string, string>) => Promise<string | null>;
}): ReactElement {
  const wording = useWording();
  const evals = useEvals(agent, project, onSave);
  return (
    <Field title={wording.evals}>
      <Text size="small" tone="muted">
        {wording.evalsHint}
      </Text>
      {evals.draft.evals.length === 0 && (
        <Text size="small" tone="faint">
          {wording.noEvals}
        </Text>
      )}
      {evals.draft.evals.map((check) => (
        <Entry check={check} evals={evals} key={check.name} />
      ))}
      <Rounds evals={evals} />
      <Adder evals={evals} />
      {evals.error !== null && (
        <Text size="small" tone="danger">
          {evals.error}
        </Text>
      )}
      <Row>
        {evals.saved && (
          <Text inline size="small" tone="muted">
            {wording.savedEvals}
          </Text>
        )}
        <Spacer />
        <Button
          disabled={!evals.dirty || evals.saving || evals.loading}
          onPress={() => void evals.save()}
          variant="primary"
        >
          {wording.saveEvals}
        </Button>
      </Row>
    </Field>
  );
}
