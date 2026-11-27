import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Option } from '../../../design-system/primitives/option.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { McpAccess, McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useMcpCatalog, type Offered, type Tools } from '../hooks/use-mcp-catalog.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O que o servidor roda: a linha de comando ou o endereço. */
function targetOf(server: McpServer): string {
  return server.transport === 'http' ? server.url : [server.command, ...server.args].join(' ');
}

/** O acesso com a ferramenta trocada: todas de novo viram "todas" (sem lista). */
function toggled(granted: McpAccess, all: readonly string[], tool: string): McpAccess {
  const current = granted.tools ?? all;
  const next = current.includes(tool)
    ? current.filter((name) => name !== tool)
    : [...current, tool];
  return next.length === all.length
    ? { server: granted.server }
    : { server: granted.server, tools: next };
}

/** As ferramentas de um servidor liberado: todas, ou cada uma marcada (perguntadas ao provedor). */
function ToolList({
  granted,
  tools,
  onChange,
}: {
  readonly granted: McpAccess;
  readonly tools: Tools | undefined;
  readonly onChange: (access: McpAccess) => void;
}): ReactElement {
  const wording = useWording();
  if (tools === undefined || tools.status === 'loading')
    return (
      <Text size="small" tone="faint">
        {wording.loadingTools}
      </Text>
    );
  if (tools.status === 'failed')
    return (
      <Text size="small" tone="danger">
        {tools.message || wording.toolsFailed}
      </Text>
    );
  const all = tools.tools.map((tool) => tool.name);
  return (
    <Stack align="stretch" gap="none">
      <Option
        label={wording.allTools}
        onPress={() => onChange({ server: granted.server })}
        selected={granted.tools === undefined}
      />
      {tools.tools.map((tool) => (
        <Option
          description={tool.description}
          key={tool.name}
          label={tool.name}
          onPress={() => onChange(toggled(granted, all, tool.name))}
          selected={granted.tools?.includes(tool.name) ?? true}
        />
      ))}
    </Stack>
  );
}

/** Um servidor oferecido: liberar (ou tirar) e, liberado, as ferramentas dele. */
function ServerAccess({
  offered,
  granted,
  tools,
  onChange,
  onInspect,
}: {
  readonly offered: Offered;
  readonly granted: McpAccess | undefined;
  readonly tools: Tools | undefined;
  readonly onChange: (access: McpAccess | null) => void;
  readonly onInspect: () => void;
}): ReactElement {
  const { server } = offered;
  const wording = useWording();
  const detail =
    granted?.tools === undefined ? wording.allTools : wording.someTools(granted.tools.length);
  return (
    <Stack align="stretch" gap="none">
      <Option
        description={granted ? detail : targetOf(server)}
        label={server.name}
        onPress={() => {
          if (granted) return onChange(null);
          onChange({ server: server.name });
          onInspect();
        }}
        selected={granted !== undefined}
      />
      {granted && <ToolList granted={granted} onChange={onChange} tools={tools} />}
    </Stack>
  );
}

/**
 * O acesso do agente novo aos servidores MCP: os servidores das contas do provedor do modelo
 * escolhido, cada um liberado ou não e, liberado, todas as ferramentas ou só as marcadas.
 */
export function AccessComponent({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const wording = useWording();
  const provider =
    editor.models.find((model) => model.id === editor.draft.model)?.provider ?? 'claude-code';
  const catalog = useMcpCatalog(provider);
  const { mcp } = editor.draft;
  const change = (name: string, access: McpAccess | null): void => {
    const others = mcp.filter((item) => item.server !== name);
    editor.change({ mcp: access ? [...others, access] : others });
  };
  return (
    <Field title={wording.mcp}>
      <Text size="small" tone="faint">
        {wording.mcpHint}
      </Text>
      <Card>
        {catalog.servers.length === 0 && (
          <Text size="small" tone="faint">
            {wording.noMcp}
          </Text>
        )}
        {catalog.servers.map((offered) => (
          <ServerAccess
            granted={mcp.find((item) => item.server === offered.server.name)}
            key={offered.server.name}
            offered={offered}
            onChange={(access) => change(offered.server.name, access)}
            onInspect={() => catalog.inspect(offered.server.name)}
            tools={catalog.tools[offered.server.name]}
          />
        ))}
      </Card>
    </Field>
  );
}
