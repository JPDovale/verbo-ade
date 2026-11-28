import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import { slugify } from '../../../../../shared/kernel/slug';
import { useBranches, type Branches } from '../hooks/use-branches.hook';
import type { Creation } from '../hooks/use-sandboxes.hook';
import { useWording } from '../hooks/use-wording.hook';
import { RecipeComponent } from './recipe.component';

/** A branch que um sandbox ganha pelo nome dele, enquanto a pessoa não escolhe outra. */
function branchFor(name: string): string {
  const slug = slugify(name);
  return slug === '' ? '' : `sandbox/${slug}`;
}

/** O que o seletor de "a partir de" mostra: as branches, e se a leitura delas falhou. */
function choicesOf(branches: Branches): { listed: readonly string[]; failed: boolean } {
  const { state } = branches;
  return {
    listed: state.status === 'ready' ? state.branches : [],
    failed: state.status === 'failed',
  };
}

/**
 * A criação de um sandbox, numa janela: o nome, a branch de onde ele sai (a base do projeto, de
 * começo) e a branch dele (`sandbox/<nome>`, de começo; vazia, a cópia fica solta). Embaixo, a
 * receita de como a aplicação sobe, que todo sandbox do projeto usa.
 */
export function NewSandboxComponent({
  project,
  onCreate,
}: {
  /** A raiz do projeto. */
  readonly project: string;
  /** Cria o sandbox: o erro, se não deu. */
  readonly onCreate: (creation: Creation) => Promise<string | undefined>;
}): ReactElement {
  const wording = useWording();
  const branches = useBranches(project);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<string | undefined>();
  const [branch, setBranch] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const from = chosen ?? branches.base ?? '';
  const own = branch ?? branchFor(name);
  const { listed, failed } = choicesOf(branches);
  const create = async (): Promise<void> => {
    setBusy(true);
    const failure = await onCreate({
      project,
      name: name.trim(),
      from,
      branch: own.trim() === '' ? null : own.trim(),
    });
    setBusy(false);
    setError(failure);
  };
  return (
    <Stack align="stretch" gap="medium">
      <Field title={wording.sandboxName}>
        <TextField focused label={wording.sandboxName} onChange={setName} value={name} />
      </Field>
      <Field title={wording.from}>
        <Dropdown
          items={listed.map((item) => ({ id: item, content: item }))}
          label={wording.from}
          onChoose={setChosen}
          selected={from}
          value={from === '' ? '—' : from}
        />
      </Field>
      {failed && (
        <Text size="small" tone="danger">
          {wording.branchesFailed}
        </Text>
      )}
      <Field title={wording.sandboxBranch}>
        <TextField label={wording.sandboxBranch} onChange={setBranch} value={own} />
        <Text size="small" tone="faint">
          {wording.detachedHint(from)}
        </Text>
      </Field>
      <Stack direction="row" gap="small" align="center">
        <Button
          disabled={busy || name.trim() === '' || from === ''}
          icon="test"
          onPress={() => void create()}
          variant="primary"
        >
          {wording.createSandbox}
        </Button>
        {busy && (
          <Text size="small" tone="faint">
            {wording.creating}
          </Text>
        )}
      </Stack>
      {error !== undefined && <Text tone="danger">{error}</Text>}
      <RecipeComponent project={project} />
    </Stack>
  );
}
