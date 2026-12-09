import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Logo } from '../../../design-system/primitives/logo.primitive';
import { Option } from '../../../design-system/primitives/option.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { ToggleCard } from '../../../design-system/primitives/toggle-card.primitive';
import type { McpAccess } from '../../../../../shared/schemas/mcp.schema';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useMcpCatalog, type Tools } from '../hooks/use-mcp-catalog.hook';
import { useWording } from '../hooks/use-wording.hook';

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

/**
 * Um servidor num cartão que se liga: o logotipo, o nome e o interruptor. Ligado, ele usa todas as
 * ferramentas, e embaixo um botão diz quantas, abrindo a lista para escolher.
 */
function Server({
  name,
  granted,
  tools,
  onChange,
  onInspect,
}: {
  readonly name: string;
  readonly granted: McpAccess | undefined;
  readonly tools: Tools | undefined;
  readonly onChange: (access: McpAccess | null) => void;
  readonly onInspect: () => void;
}): ReactElement {
  const wording = useWording();
  const [open, setOpen] = useState(false);
  return (
    <ToggleCard
      label={name}
      leading={<Logo name={name} />}
      on={granted !== undefined}
      onToggle={() => {
        if (granted) return onChange(null);
        onChange({ server: name });
        onInspect();
      }}
    >
      {granted && (
        <Stack align="stretch" gap="none">
          <Stack direction="row" gap="none">
            <Button
              icon="mcp"
              onPress={() => {
                setOpen(!open);
                onInspect();
              }}
              variant="quiet"
            >
              {granted.tools === undefined
                ? wording.allTools
                : wording.someTools(granted.tools.length)}
            </Button>
          </Stack>
          {open && <ToolList granted={granted} onChange={onChange} tools={tools} />}
        </Stack>
      )}
    </ToggleCard>
  );
}

/**
 * O acesso do agente aos servidores MCP das contas do provedor do modelo: cada servidor num cartão
 * que se liga, em quantas colunas couberem (e os que ele já tinha, mesmo que a conta não os tenha mais).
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
  const offered = catalog.servers.map(({ server }) => server.name);
  const names = [
    ...offered,
    ...mcp.map((item) => item.server).filter((name) => !offered.includes(name)),
  ];
  return (
    <Field title={wording.mcp}>
      {names.length === 0 && (
        <Text size="small" tone="faint">
          {wording.noMcp}
        </Text>
      )}
      <Grid fluid>
        {names.map((name) => (
          <Server
            granted={mcp.find((item) => item.server === name)}
            key={name}
            name={name}
            onChange={(access) => change(name, access)}
            onInspect={() => catalog.inspect(name)}
            tools={catalog.tools[name]}
          />
        ))}
      </Grid>
    </Field>
  );
}
