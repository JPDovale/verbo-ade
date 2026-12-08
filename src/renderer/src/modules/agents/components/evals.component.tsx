import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AgentEval } from '../../../../../shared/schemas/agent.schema';
import type { Evals } from '../hooks/use-evals.hook';
import { useWording } from '../hooks/use-wording.hook';
import { OptionsComponent } from './options.component';

/** O texto com que um script novo começa: o shell, parando no primeiro erro. */
const STARTER = '#!/bin/sh\nset -e\n\n';

/** As rodadas que dá para escolher. */
const ROUNDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Um eval da lista: o nome e o que ele roda, o botão de tirar e, num script, o texto, que se abre. */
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
  const remove = (
    <IconButton
      icon="remove"
      label={wording.removeEval(check.name)}
      onPress={() => evals.remove(check.name)}
      shape="tiny"
      tone="danger"
    />
  );
  const summary = (
    <>
      <Text inline>{check.name}</Text>
      <Text inline mono size="small" tone="faint">
        {check.script ?? `${wording.suite}: ${check.suite ?? ''}`}
      </Text>
    </>
  );
  if (file === undefined)
    return (
      <Disclosure
        action={remove}
        label={check.name}
        onToggle={() => setOpen(!open)}
        open={open}
        summary={summary}
      >
        <Text size="small" tone="faint">
          {wording.suiteHint(check.suite ?? '')}
        </Text>
      </Disclosure>
    );
  return (
    <Disclosure
      action={remove}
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
  );
}

/** O formulário de um eval novo: o nome e um script (com o texto) ou uma bateria dos testes. */
function Adder({
  evals,
  onAdded,
}: {
  readonly evals: Evals;
  readonly onAdded: () => void;
}): ReactElement {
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
    onAdded();
  };
  return (
    <Stack align="stretch" gap="small">
      <Stack direction="row" gap="small">
        <TextField label={wording.evalName} onChange={setName} value={name} />
        <Segmented
          label={wording.evalKind}
          onChoose={(id) => setKind(id === 'suite' ? 'suite' : 'script')}
          options={[
            { id: 'script', name: wording.script },
            { id: 'suite', name: wording.suite },
          ]}
          selected={kind}
        />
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

/** Até quantas rodadas o agente tem para os evals passarem, num seletor de 1 a 10. */
function Rounds({ evals }: { readonly evals: Evals }): ReactElement {
  const wording = useWording();
  const counts = ROUNDS.map(String);
  return (
    <Stack direction="row" gap="tiny">
      <Text inline size="small" tone="muted">
        {wording.rounds}
      </Text>
      <OptionsComponent
        label={wording.attempts(evals.draft.attempts)}
        names={Object.fromEntries(counts.map((count) => [count, count]))}
        onChoose={(id) => evals.setAttempts(Number(id))}
        options={counts}
        selected={String(evals.draft.attempts)}
        variant="chip"
      />
    </Stack>
  );
}

/**
 * Os evals de um agente, na coluna do lado da edição dele: a lista (cada script se abre para
 * editar), até quantas rodadas para passarem e o "Novo eval", que abre o formulário. Gravam junto
 * com o agente, no salvar da janela: o `agent.md` e a pasta `evals/` dele.
 */
export function EvalsComponent({ evals }: { readonly evals: Evals }): ReactElement {
  const wording = useWording();
  const [adding, setAdding] = useState(false);
  return (
    <Field title={wording.evals}>
      {evals.draft.evals.length === 0 && (
        <Text size="small" tone="faint">
          {wording.noEvals}
        </Text>
      )}
      {evals.draft.evals.map((check) => (
        <Entry check={check} evals={evals} key={check.name} />
      ))}
      {evals.draft.evals.length > 0 && <Rounds evals={evals} />}
      <Stack direction="row">
        <Button icon="add" onPress={() => setAdding(!adding)} variant="quiet">
          {wording.newEval}
        </Button>
      </Stack>
      {adding && <Adder evals={evals} onAdded={() => setAdding(false)} />}
    </Field>
  );
}
