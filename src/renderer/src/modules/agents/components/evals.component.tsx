import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { AddCard } from '../../../design-system/primitives/add-card.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { IconTile } from '../../../design-system/primitives/icon-tile.primitive';
import { ItemCard } from '../../../design-system/primitives/item-card.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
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

/** O que um eval aberto mostra: o script, para editar, ou o que a bateria faz. */
function Body({
  check,
  evals,
}: {
  readonly check: AgentEval;
  readonly evals: Evals;
}): ReactElement {
  const wording = useWording();
  const file = check.script?.slice('evals/'.length);
  if (file === undefined)
    return (
      <Text size="small" tone="faint">
        {wording.suiteHint(check.suite ?? '')}
      </Text>
    );
  return (
    <TextArea
      label={wording.scriptText}
      onChange={(text) => evals.editScript(file, text)}
      value={evals.draft.scripts[file] ?? ''}
      variant="code"
    />
  );
}

/** Um eval da lista, num cartão: o nome e o que ele roda; aberto, o script (ou o que a bateria faz). */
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
  return (
    <ItemCard
      detail={check.script ?? `${wording.suite}: ${check.suite ?? ''}`}
      label={check.name}
      leading={<IconTile name={file === undefined ? 'test' : 'terminal'} />}
      onToggle={() => setOpen(!open)}
      open={open}
      title={check.name}
      trailing={
        <IconButton
          icon="remove"
          label={wording.removeEval(check.name)}
          onPress={() => evals.remove(check.name)}
          shape="small"
          tone="danger"
        />
      }
    >
      {open && <Body check={check} evals={evals} />}
    </ItemCard>
  );
}

/** Um eval novo, num cartão aceso: o nome e o tipo em cima; embaixo, o script (ou a bateria) e o adicionar. */
function Adder({
  evals,
  onDone,
}: {
  readonly evals: Evals;
  readonly onDone: () => void;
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
    onDone();
  };
  return (
    <ItemCard
      leading={<IconTile name={kind === 'suite' ? 'test' : 'terminal'} />}
      open
      title={<TextField focused label={wording.evalName} onChange={setName} value={name} />}
      trailing={
        <Segmented
          label={wording.evalKind}
          onChoose={(id) => setKind(id === 'suite' ? 'suite' : 'script')}
          options={[
            { id: 'script', name: wording.script },
            { id: 'suite', name: wording.suite },
          ]}
          selected={kind}
        />
      }
    >
      {kind === 'script' ? (
        <TextArea label={wording.scriptText} onChange={setText} value={text} variant="code" />
      ) : (
        <TextField label={wording.suiteId} onChange={setSuite} onSubmit={add} value={suite} />
      )}
      <Stack direction="row" gap="small">
        <Spacer />
        <Button onPress={onDone} variant="quiet">
          {wording.cancel}
        </Button>
        <Button disabled={!ready} onPress={add} variant="primary">
          {wording.addEval}
        </Button>
      </Stack>
    </ItemCard>
  );
}

/** Até quantas rodadas o agente tem para os evals passarem, num seletor de 1 a 10. */
function Rounds({ evals }: { readonly evals: Evals }): ReactElement {
  const wording = useWording();
  const counts = ROUNDS.map(String);
  return (
    <Stack direction="row" gap="tiny">
      <Text inline size="small" tone="faint">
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
 * Os evals de um agente, nas configurações dele: cada um num cartão (o de um script se abre para
 * editar), até quantas rodadas para passarem na linha do título e, no fim, o cartão de um novo.
 * Gravam junto com o agente, no salvar da janela: o `agent.md` e a pasta `evals/` dele.
 */
export function EvalsComponent({ evals }: { readonly evals: Evals }): ReactElement {
  const wording = useWording();
  const [adding, setAdding] = useState(false);
  return (
    <Field action={evals.draft.evals.length > 0 && <Rounds evals={evals} />} title={wording.evals}>
      <Stack align="stretch" gap="small">
        {evals.draft.evals.map((check) => (
          <Entry check={check} evals={evals} key={check.name} />
        ))}
        {adding ? (
          <Adder evals={evals} onDone={() => setAdding(false)} />
        ) : (
          <AddCard label={wording.newEval} onPress={() => setAdding(true)} />
        )}
      </Stack>
    </Field>
  );
}
