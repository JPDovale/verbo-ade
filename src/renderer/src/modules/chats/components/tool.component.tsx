import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useFile } from '../hooks/use-file.hook';
import { useWording } from '../hooks/use-wording.hook';

type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

/** A saída inteira do comando, lida de `outputs/` só quando a pessoa pede. */
function FullOutput({
  chat,
  path,
}: {
  readonly chat: string;
  readonly path: string;
}): ReactElement {
  const wording = useWording();
  const file = useFile(chat, path);
  if (file.status === 'text') return <Output text={file.text} />;
  if (file.status === 'failed')
    return (
      <Text size="small" tone="danger">
        {wording.fileFailed}
      </Text>
    );
  return (
    <Text size="small" tone="faint">
      {wording.loading}
    </Text>
  );
}

export interface ToolProps {
  /** O id do chat, para ler a saída. */
  readonly chat: string;
  readonly tool: ToolEvent;
  /** O resultado, quando a ferramenta já terminou. */
  readonly result: ResultEvent | undefined;
}

/**
 * Uma ferramenta que o assistente chamou: o nome, a entrada (o comando), o resumo do resultado e,
 * quando houve saída, o botão de ver a saída inteira.
 */
export function ToolComponent({ chat, tool, result }: ToolProps): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  const output = result?.output;
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Icon name="terminal" size="small" tone="faint" />
        <Text inline size="small" tone="muted">
          {tool.name}
        </Text>
      </Stack>
      {tool.input && <Output text={tool.input} />}
      {result && (
        <Text size="small" tone={result.ok ? 'faint' : 'danger'}>
          {result.summary}
        </Text>
      )}
      {output && (
        <Stack align="start" gap="tiny">
          <Button icon="more" onPress={() => setOpen(!open)} variant="quiet">
            {open ? wording.hideOutput : wording.output}
          </Button>
        </Stack>
      )}
      {output && open && <FullOutput chat={chat} path={output} />}
    </Stack>
  );
}
