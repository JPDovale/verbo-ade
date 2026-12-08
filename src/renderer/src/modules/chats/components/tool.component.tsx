import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Output } from '../../../design-system/primitives/output.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useHarnesses } from '../../settings/hooks/use-harnesses.hook';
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

/** A primeira linha da entrada (o comando), para a linha fechada. */
function firstLine(input: string): string {
  return input.split('\n', 1)[0] ?? '';
}

/**
 * A linguagem da entrada: um comando de shell (uma ferramenta que algum harness declara como a de
 * shell) é bash; o resto, a que o texto aparentar.
 */
function inputLanguage(name: string, shells: readonly string[]): string | undefined {
  return shells.includes(name) ? 'bash' : undefined;
}

/** Como a ferramenta está: rodando, deu certo ou falhou. */
function Status({ result }: { readonly result: ResultEvent | undefined }): ReactElement {
  if (!result) return <Icon name="loading" size="tiny" tone="faint" />;
  return result.ok ? (
    <Icon name="ok" size="tiny" tone="positive" />
  ) : (
    <Icon name="close" size="tiny" tone="danger" />
  );
}

/**
 * Uma ferramenta que o assistente chamou, fechada numa linha: o ícone, o nome, o começo do comando e
 * como ela está (rodando, certo, falhou). Aberta, a entrada inteira e, quando houve saída, o botão de
 * ver a saída inteira (sem saída, o resumo do resultado, que é tudo o que ela disse).
 */
export function ToolComponent({ chat, tool, result }: ToolProps): ReactElement {
  const wording = useWording();
  const shells = useHarnesses().flatMap((harness) => harness.shell);
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const output = result?.output;
  return (
    <Disclosure
      label={tool.name}
      onToggle={() => setExpanded(!expanded)}
      open={expanded}
      summary={
        <>
          <Icon name="terminal" size="tiny" tone="faint" />
          <Text inline size="small" tone="muted">
            {tool.name}
          </Text>
          <Text inline size="small" tone="faint">
            {firstLine(tool.input)}
          </Text>
          <Status result={result} />
        </>
      }
    >
      {tool.input && <Output language={inputLanguage(tool.name, shells)} text={tool.input} />}
      {result && !output && (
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
    </Disclosure>
  );
}
