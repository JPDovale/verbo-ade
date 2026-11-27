import { useState, type ReactElement } from 'react';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useWording } from '../hooks/use-wording.hook';
import { ToolComponent } from './tool.component';

type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

export interface ToolsProps {
  readonly chat: string;
  /** As ferramentas chamadas em sequência, na ordem. */
  readonly tools: readonly ToolEvent[];
  /** Os resultados das ferramentas, pela chamada. */
  readonly results: ReadonlyMap<string, ResultEvent>;
}

/** Como o grupo está: alguma rodando, alguma falhou, ou todas deram certo. */
function Status({
  done,
  failed,
}: {
  readonly done: boolean;
  readonly failed: boolean;
}): ReactElement {
  if (!done) return <Icon name="loading" size="tiny" tone="faint" />;
  return failed ? (
    <Icon name="close" size="tiny" tone="danger" />
  ) : (
    <Icon name="ok" size="tiny" tone="positive" />
  );
}

/**
 * Uma sequência de ferramentas que o assistente chamou, fechada num item só com quantas foram (e se
 * alguma ainda roda ou falhou). Aberto, cada ferramenta numa linha, coladas, e cada uma abre sozinha.
 */
export function ToolsComponent({ chat, tools, results }: ToolsProps): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  const finished = tools.map((tool) => results.get(tool.call));
  const done = finished.every((result) => result !== undefined);
  const failed = finished.some((result) => result?.ok === false);
  const title = done ? wording.ranTools(tools.length) : wording.runningTools(tools.length);
  return (
    <Disclosure
      label={title}
      onToggle={() => setOpen(!open)}
      open={open}
      summary={
        <>
          <Icon name="terminal" size="tiny" tone="faint" />
          <Text inline size="small" tone="muted">
            {title}
          </Text>
          <Status done={done} failed={failed} />
        </>
      }
    >
      <Stack align="stretch" gap="none">
        {tools.map((tool) => (
          <ToolComponent chat={chat} key={tool.call} result={results.get(tool.call)} tool={tool} />
        ))}
      </Stack>
    </Disclosure>
  );
}
