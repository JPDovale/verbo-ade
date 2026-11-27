import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SettingRow } from '../../../design-system/patterns/setting-row.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Card } from '../../../design-system/primitives/card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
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
 * Os servidores MCP de uma conta, numa janela ao lado das conexões: o que eles são (o chat da conta
 * usa todos, cada agente os que receber), os já conectados (ou, sem nenhum, um convite), e o
 * catálogo de servidores prontos para conectar, como nos próprios Claude Code e Codex. Um servidor
 * fora do catálogo entra pelo endereço HTTP, no botão discreto do canto.
 */
export function McpsComponent({ id }: { readonly id: string }): ReactElement {
  const wording = useWording();
  const mcps = useMcps(id);
  const catalog = useCatalog();
  const [adding, setAdding] = useState(false);
  const { state, inventory } = mcps;
  const names = new Set(state.status === 'ready' ? state.servers.map((server) => server.name) : []);
  return (
    <>
      <Stack direction="row" gap="small">
        <Text size="small" tone="muted">
          {wording.mcpsHint}
        </Text>
        {!adding && (
          <Button icon="add" onPress={() => setAdding(true)} variant="quiet">
            {wording.addHttp}
          </Button>
        )}
      </Stack>
      {state.status === 'failed' && <Text tone="danger">{state.message}</Text>}
      {inventory.status === 'failed' && <Text tone="danger">{inventory.message}</Text>}
      {adding && <ServerFormComponent onAdd={mcps.add} onClose={() => setAdding(false)} />}
      <Connected mcps={mcps} />
      <Field title={wording.available}>
        <Card>
          {catalog.map((preset) => (
            <PresetComponent
              installed={names.has(preset.id)}
              key={preset.id}
              onInstall={mcps.install}
              preset={preset}
            />
          ))}
        </Card>
      </Field>
    </>
  );
}
