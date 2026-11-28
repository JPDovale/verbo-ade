import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useWording } from '../hooks/use-wording.hook';
import { RecipeComponent } from './recipe.component';

/**
 * Subir a aplicação, numa janela: na pasta em que se trabalha agora (a raiz do projeto, ou a worktree
 * de um agente), na branch em que ela está, sem cópia nem branch nova; portas e containers só dela a
 * separam das outras execuções. Embaixo, a receita de como a aplicação sobe, que todo sandbox do
 * projeto usa.
 */
export function NewSandboxComponent({
  project,
  place,
  onCreate,
}: {
  /** A raiz do projeto. */
  readonly project: string;
  /** Onde se trabalha agora (a pasta em que a aplicação sobe); sem ele, a raiz do projeto. */
  readonly place: string | undefined;
  /** Sobe a aplicação na pasta: o erro, se não deu. */
  readonly onCreate: (folder: string) => Promise<string | undefined>;
}): ReactElement {
  const wording = useWording();
  const folder = place ?? project;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const create = async (): Promise<void> => {
    setBusy(true);
    const failure = await onCreate(folder);
    setBusy(false);
    setError(failure);
  };
  return (
    <Stack align="stretch" gap="medium">
      <Field title={wording.runFolder}>
        <Text size="small">{folder}</Text>
        <Text size="small" tone="faint">
          {wording.runHint}
        </Text>
      </Field>
      <Stack direction="row" gap="small" align="center">
        <Button disabled={busy} icon="test" onPress={() => void create()} variant="primary">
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
