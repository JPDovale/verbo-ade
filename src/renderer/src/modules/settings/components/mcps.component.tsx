import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { CodeHost } from '../../../../../shared/schemas/code-host.schema';
import { useCatalog } from '../hooks/use-catalog.hook';
import { useMcps, type Mcps } from '../hooks/use-mcps.hook';
import { useWording } from '../hooks/use-wording.hook';
import { PresetComponent } from './preset.component';
import { ServerComponent } from './server.component';
import { ServerFormComponent } from './server-form.component';

/** Os servidores já conectados, com o estado da última verificação e verificar no provedor. */
function Connected({ mcps }: { readonly mcps: Mcps }): ReactElement {
  const wording = useWording();
  const { state, inventory } = mcps;
  const servers = state.status === 'ready' ? state.servers : [];
  const seen = inventory.status === 'ready' ? inventory.servers : [];
  if (servers.length === 0)
    return (
      <Stack align="center" gap="tiny">
        <Icon name="mcp" size="large" tone="faint" />
        <Text size="small">{wording.emptyTitle}</Text>
        <Text size="small" tone="faint">
          {wording.emptyHint}
        </Text>
      </Stack>
    );
  return (
    <Field title={wording.connectedServers}>
      <Card>
        {servers.map((server) => (
          <ServerComponent
            key={server.name}
            onRemove={mcps.remove}
            seen={seen.find((item) => item.server === server.name)}
            server={server}
          />
        ))}
        <SettingRow description={wording.checkHint} title={wording.check}>
          <Button
            disabled={inventory.status === 'checking'}
            icon={inventory.status === 'checking' ? 'loading' : 'test'}
            onPress={mcps.check}
            variant="secondary"
          >
            {wording.check}
          </Button>
        </SettingRow>
      </Card>
    </Field>
  );
}

/**
 * Os servidores MCP de uma conta, numa janela ao lado das conexões: os já conectados (ou, sem
 * nenhum, um convite) e o catálogo de servidores prontos para conectar, em seções e numa grade de
 * duas colunas, como nos próprios Claude Code e Codex. Um servidor fora do catálogo entra pelo
 * endereço HTTP ou por um comando local, nos botões discretos do canto.
 */
export function McpsComponent({
  id,
  host = null,
}: {
  readonly id: string;
  /** A hospedagem do código, como o adapter a declara: o servidor MCP dela entra no catálogo. */
  readonly host?: CodeHost | null;
}): ReactElement {
  const wording = useWording();
  const mcps = useMcps(id);
  const catalog = useCatalog(host);
  const [adding, setAdding] = useState<McpServer['transport'] | undefined>();
  const { state, inventory } = mcps;
  const names = new Set(state.status === 'ready' ? state.servers.map((server) => server.name) : []);
  return (
    <>
      <Stack direction="row" gap="small">
        <Spacer />
        {adding === undefined && (
          <>
            <Button icon="add" onPress={() => setAdding('stdio')} variant="quiet">
              {wording.addStdio}
            </Button>
            <Button icon="add" onPress={() => setAdding('http')} variant="quiet">
              {wording.addHttp}
            </Button>
          </>
        )}
      </Stack>
      {state.status === 'failed' && <Text tone="danger">{state.message}</Text>}
      {inventory.status === 'failed' && <Text tone="danger">{inventory.message}</Text>}
      {adding !== undefined && (
        <ServerFormComponent
          key={adding}
          onAdd={mcps.add}
          onClose={() => setAdding(undefined)}
          transport={adding}
        />
      )}
      <Connected mcps={mcps} />
      {catalog.map((section) => (
        <Field key={section.id} title={section.title}>
          <Grid>
            {section.presets.map((preset) => (
              <PresetComponent
                installed={names.has(preset.id)}
                key={preset.id}
                onInstall={mcps.install}
                preset={preset}
              />
            ))}
          </Grid>
        </Field>
      ))}
    </>
  );
}
