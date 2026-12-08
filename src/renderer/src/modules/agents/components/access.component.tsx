import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Disclosure } from '../../../design-system/primitives/disclosure.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Option } from '../../../design-system/primitives/option.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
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

/** Um servidor liberado: o nome e quantas ferramentas, que se abre nelas, e o botão de tirar. */
function Granted({
  granted,
  tools,
  onChange,
}: {
  readonly granted: McpAccess;
  readonly tools: Tools | undefined;
  readonly onChange: (access: McpAccess | null) => void;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  return (
    <Disclosure
      action={
        <IconButton
          icon="remove"
          label={wording.revokeServer(granted.server)}
          onPress={() => onChange(null)}
          shape="tiny"
          tone="danger"
        />
      }
      label={`${granted.server}: ${wording.chooseTools}`}
      onToggle={() => setOpen(!open)}
      open={open}
      summary={
        <>
          <Text inline>{granted.server}</Text>
          <Spacer />
          <Text inline size="small" tone="faint">
            {granted.tools === undefined
              ? wording.allTools
              : wording.someTools(granted.tools.length)}
          </Text>
        </>
      }
    >
      <ToolList granted={granted} onChange={onChange} tools={tools} />
    </Disclosure>
  );
}

/** Os servidores ainda sem acesso, abertos pelo "Dar acesso": escolher um o libera. */
function Offer({
  servers,
  onGrant,
}: {
  readonly servers: readonly Offered[];
  readonly onGrant: (name: string) => void;
}): ReactElement | null {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  if (servers.length === 0) return null;
  return (
    <Stack align="stretch" gap="none">
      <Stack direction="row">
        <Button icon="add" onPress={() => setOpen(!open)} variant="quiet">
          {wording.grantServer}
        </Button>
      </Stack>
      {open &&
        servers.map(({ server }) => (
          <Option
            description={targetOf(server)}
            key={server.name}
            label={server.name}
            onPress={() => {
              setOpen(false);
              onGrant(server.name);
            }}
            selected={false}
          />
        ))}
    </Stack>
  );
}

/**
 * O acesso do agente aos servidores MCP das contas do provedor do modelo: os liberados, cada um numa
 * linha com quantas ferramentas ele usa (que se abre para marcar quais) e o botão de tirar; embaixo,
 * dar acesso a um dos outros.
 */
export function AccessComponent({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const wording = useWording();
  const provider = editor.harness?.id ?? '';
  const catalog = useMcpCatalog(provider);
  const { mcp } = editor.draft;
  const change = (name: string, access: McpAccess | null): void => {
    const others = mcp.filter((item) => item.server !== name);
    editor.change({ mcp: access ? [...others, access] : others });
  };
  const offered = catalog.servers.filter(
    ({ server }) => !mcp.some((item) => item.server === server.name),
  );
  return (
    <Field title={wording.mcp}>
      {catalog.servers.length === 0 && (
        <Text size="small" tone="faint">
          {wording.noMcp}
        </Text>
      )}
      {mcp.map((granted) => (
        <Granted
          granted={granted}
          key={granted.server}
          onChange={(access) => change(granted.server, access)}
          tools={catalog.tools[granted.server]}
        />
      ))}
      <Offer
        onGrant={(name) => {
          change(name, { server: name });
          catalog.inspect(name);
        }}
        servers={offered}
      />
    </Field>
  );
}
