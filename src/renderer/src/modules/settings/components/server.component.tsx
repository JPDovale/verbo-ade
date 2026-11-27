import type { ReactElement } from 'react';
import type { McpInventory, McpServer } from '../../../../../shared/schemas/mcp.schema';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Monogram } from '../../../design-system/primitives/monogram.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O que o servidor roda: a linha de comando ou o endereço. */
function targetOf(server: McpServer): string {
  return server.transport === 'http' ? server.url : [server.command, ...server.args].join(' ');
}

/** O ponto de estado do servidor na última verificação (nenhum antes dela). */
function Status({ seen }: { readonly seen: McpInventory | undefined }): ReactElement | null {
  const wording = useWording();
  if (!seen) return null;
  const label = seen.detail ?? wording.statuses[seen.status];
  if (seen.status === 'connected') return <Dot label={label} tone="positive" />;
  return <Dot label={label} tone={seen.status === 'pending' ? 'pending' : 'danger'} />;
}

/** Depois de verificar: as ferramentas do servidor, ou por que ele não subiu. */
function Seen({ seen }: { readonly seen: McpInventory | undefined }): ReactElement | null {
  const wording = useWording();
  if (!seen) return null;
  if (seen.detail)
    return (
      <Text size="small" tone="danger">
        {seen.detail}
      </Text>
    );
  const tools = seen.tools.map((tool) => tool.name).join(', ');
  return (
    <Text size="small" tone="faint">
      {tools === '' ? wording.toolCount(0) : `${wording.toolCount(seen.tools.length)}: ${tools}`}
    </Text>
  );
}

export interface ServerProps {
  readonly server: McpServer;
  /** Como o provedor viu o servidor na última verificação. */
  readonly seen: McpInventory | undefined;
  readonly onRemove: (name: string) => void;
}

/**
 * Um servidor MCP conectado à conta, numa linha: a inicial, o nome, o que ele roda e remover;
 * verificado, o estado ao lado do nome e, embaixo, as ferramentas dele ou por que não subiu.
 */
export function ServerComponent({ server, seen, onRemove }: ServerProps): ReactElement {
  const text = useText();
  return (
    <Row>
      <Monogram name={server.name} />
      <Stack align="stretch" fill gap="none">
        <Stack direction="row" gap="small">
          <Text inline size="small">
            {server.name}
          </Text>
          <Status seen={seen} />
        </Stack>
        <Text inline size="small" tone="faint">
          {targetOf(server)}
        </Text>
        <Seen seen={seen} />
      </Stack>
      <IconButton
        icon="remove"
        label={text.remove}
        onPress={() => onRemove(server.name)}
        shape="small"
        tone="danger"
      />
    </Row>
  );
}
