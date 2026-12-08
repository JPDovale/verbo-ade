import { useState, type ReactElement } from 'react';
import { Markdown } from '../../../design-system/primitives/markdown.primitive';
import { Pair } from '../../../design-system/primitives/pair.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Surface } from '../../../design-system/primitives/surface.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O prompt formatado (o Markdown desenhado), ou o aviso de que não há. */
function Rendered({ prompt }: { readonly prompt: string }): ReactElement {
  const text = useText();
  return (
    <Surface>
      {prompt.trim() === '' ? (
        <Text tone="faint">{text.noPrompt}</Text>
      ) : (
        <Markdown>{prompt}</Markdown>
      )}
    </Surface>
  );
}

/**
 * O prompt de um agente, na edição dele: lido, com o Markdown formatado; editando, o texto em fonte
 * monoespaçada ao lado da prévia formatada (numa janela estreita, a prévia desce). Em cima, quantas
 * linhas ele tem e a troca entre ler e editar.
 */
export function PromptComponent({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (prompt: string) => void;
}): ReactElement {
  const text = useText();
  const wording = useWording();
  const [mode, setMode] = useState<'read' | 'edit'>('read');
  return (
    <Stack align="stretch" gap="small">
      <Stack direction="row" gap="small">
        <Text inline size="heading">
          {text.prompt}
        </Text>
        <Text inline size="small" tone="faint">
          {wording.promptLines(value === '' ? 0 : value.split('\n').length)}
        </Text>
        <Spacer />
        <Segmented
          label={wording.promptMode}
          onChoose={(id) => setMode(id === 'edit' ? 'edit' : 'read')}
          options={[
            { id: 'read', name: wording.read },
            { id: 'edit', name: wording.edit },
          ]}
          selected={mode}
        />
      </Stack>
      {mode === 'read' ? (
        <Rendered prompt={value} />
      ) : (
        <Pair>
          <TextArea
            label={text.prompt}
            onChange={onChange}
            placeholder={text.promptHint}
            value={value}
            variant="document"
          />
          <Stack align="stretch" gap="tiny">
            <Text size="small" tone="faint">
              {wording.preview}
            </Text>
            <Rendered prompt={value} />
          </Stack>
        </Pair>
      )}
    </Stack>
  );
}
