import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { useRecipe } from '../hooks/use-recipe.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O editor depois que a receita chegou: o texto começa no escrito, senão no sugerido. */
function Editor({
  initial,
  suggested,
  onSave,
}: {
  readonly initial: string;
  readonly suggested: boolean;
  readonly onSave: (text: string) => Promise<string | undefined>;
}): ReactElement {
  const wording = useWording();
  const [text, setText] = useState(initial);
  const [said, setSaid] = useState<{ tone: 'faint' | 'danger'; text: string } | undefined>();
  return (
    <Stack align="stretch" gap="small">
      <Text size="small" tone="faint">
        {suggested ? wording.recipeSuggested : wording.recipeHint}
      </Text>
      <TextArea label={wording.recipe} onChange={setText} value={text} />
      <Stack direction="row" gap="small" align="center">
        <Button
          icon="ok"
          onPress={() =>
            void onSave(text).then((failure) =>
              setSaid(
                failure === undefined
                  ? { tone: 'faint', text: wording.recipeSaved }
                  : { tone: 'danger', text: failure },
              ),
            )
          }
        >
          {wording.saveRecipe}
        </Button>
        {said && (
          <Text size="small" tone={said.tone}>
            {said.text}
          </Text>
        )}
      </Stack>
    </Stack>
  );
}

/**
 * Como a aplicação do projeto sobe num sandbox: a receita (`.verbo/sandbox.yaml`) num campo de
 * texto, para ajustar e gravar. Sem receita, o campo começa na que foi mapeada do repositório.
 */
export function RecipeComponent({ project }: { readonly project: string }): ReactElement {
  const wording = useWording();
  const recipe = useRecipe(project);
  const { state } = recipe;
  return (
    <Field title={wording.recipe}>
      {state.status === 'failed' && <Text tone="danger">{state.error.message}</Text>}
      {state.status === 'ready' && (
        <Editor
          initial={state.text ?? state.suggested}
          key={project}
          onSave={(text) => recipe.save(text).then((failure) => failure?.message)}
          suggested={state.text === null}
        />
      )}
    </Field>
  );
}
