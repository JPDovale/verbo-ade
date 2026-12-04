import type { ReactElement } from 'react';
import { Checkbox } from '../../../design-system/primitives/checkbox.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { ItemLine } from '../../../design-system/primitives/item-line.primitive';
import { Slot } from '../../../design-system/primitives/slot.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type {
  Sandbox,
  SandboxApp,
  SandboxContainer,
} from '../../../../../shared/schemas/sandbox.schema';
import { useContainers } from '../hooks/use-containers.hook';
import { useHealthWording } from '../hooks/use-health-wording.hook';
import { useWording } from '../hooks/use-wording.hook';

/** O começo das variáveis de porta de um serviço dos composes (`COMPOSE_POSTGRES_`). */
function prefixOf(service: string): string {
  return `COMPOSE_${service.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_`;
}

/** A porta de dentro do container de uma variável de compose (`COMPOSE_OTEL_COLLECTOR_4317` → 4317). */
function targetOf(variable: string): string {
  return /_(\d+)(?:_\d+)?$/.exec(variable)?.[1] ?? variable;
}

/**
 * Uma porta da aplicação: com comando próprio, a caixa de subir na próxima vez e o nome dela; com o
 * sandbox de pé e a porta conferida, o ponto de se ela responde.
 */
function AppRow({
  variable,
  port,
  app,
  healthy,
  boxed,
  onChoose,
  onVisit,
}: {
  readonly variable: string;
  readonly port: number;
  readonly app: SandboxApp | undefined;
  /** Se a porta conferida responde agora (sem conferir, ou parado, nada). */
  readonly healthy: boolean | undefined;
  /** Se a lista tem caixas: aí as colunas de caixa e de botão ficam guardadas. */
  readonly boxed: boolean;
  readonly onChoose: (chosen: boolean) => void;
  readonly onVisit: (port: number) => void;
}): ReactElement {
  const wording = useWording();
  const said = useHealthWording();
  const box =
    app === undefined ? (
      <Slot of="box" />
    ) : (
      <Checkbox
        checked={app.chosen}
        label={wording.chooseContainer(app.name)}
        onChange={onChoose}
      />
    );
  return (
    <ItemLine
      after={boxed ? <Slot /> : undefined}
      before={boxed ? box : undefined}
      links={[{ value: String(port), label: wording.openPort(port), onPress: () => onVisit(port) }]}
      mark={
        healthy === undefined ? undefined : (
          <Dot
            label={healthy ? said.answers : said.silent}
            tone={healthy ? 'positive' : 'pending'}
          />
        )
      }
      name={app?.name ?? wording.portName(variable)}
    />
  );
}

/**
 * Um serviço dos composes: a caixa de subir na próxima vez, o ponto de no ar, o nome, as portas dele
 * lado a lado e, no ar com o sandbox de pé, o botão de parar só ele.
 */
function ServiceRow({
  container,
  ports,
  up,
  onChoose,
  onHalt,
  onVisit,
}: {
  readonly container: SandboxContainer;
  readonly ports: readonly [string, number][];
  readonly up: boolean;
  readonly onChoose: (chosen: boolean) => void;
  readonly onHalt: () => void;
  readonly onVisit: (port: number) => void;
}): ReactElement {
  const wording = useWording();
  const { name, chosen, needed, running } = container;
  const live = up && running;
  return (
    <ItemLine
      after={
        live ? (
          <IconButton
            icon="stop"
            label={wording.stopContainer(name)}
            onPress={onHalt}
            shape="tiny"
            tone="raised"
          />
        ) : (
          <Slot />
        )
      }
      before={
        <Checkbox checked={chosen} label={wording.chooseContainer(name)} onChange={onChoose} />
      }
      links={ports.map(([variable, port]) => ({
        value: String(port),
        label: wording.openServicePort(port, targetOf(variable)),
        onPress: () => onVisit(port),
      }))}
      mark={
        <Dot
          label={live ? wording.containerUp : wording.containerDown}
          tone={live ? 'positive' : 'idle'}
        />
      }
      name={needed ? `${name} (${wording.neededContainer})` : name}
    />
  );
}

/**
 * A lista da seção de um sandbox, numa coluna só (só depois de ler os serviços; antes, o aviso de que
 * está lendo): as portas da aplicação (as com comando próprio,
 * como cada front, com a caixa de subir na próxima vez) e cada serviço dos composes numa linha, com a
 * caixa à esquerda (desmarcar não para um que está no ar), as portas dele lado a lado (que abrem no
 * navegador do app) e, com o sandbox de pé e o serviço no ar, o botão de parar só ele.
 */
export function ContainersComponent({
  sandbox,
  up,
  onVisit,
}: {
  readonly sandbox: Sandbox;
  /** Se o sandbox está (ou vai estar) de pé: parado, nada se para. */
  readonly up: boolean;
  readonly onVisit: (port: number) => void;
}): ReactElement {
  const wording = useWording();
  const { loaded, containers, apps, choose, chooseApp, halt } = useContainers(sandbox.id);
  // Antes de saber os serviços, as portas não aparecem: soltas, elas seriam outra lista (uma linha
  // por variável) que depois se junta nos serviços.
  if (!loaded)
    return (
      <Text size="small" tone="faint">
        {wording.loading}
      </Text>
    );
  const entries = Object.entries(sandbox.ports);
  const ofService = (service: string): [string, number][] =>
    entries.filter(([variable]) => variable.startsWith(prefixOf(service)));
  const owned = new Set(containers.flatMap(({ name }) => ofService(name).map(([key]) => key)));
  const boxed = containers.length > 0 || apps.length > 0;
  return (
    <Stack align="stretch" gap="none">
      {entries
        .filter(([variable]) => !owned.has(variable))
        .map(([variable, port]) => (
          <AppRow
            app={apps.find(({ env }) => env === variable)}
            boxed={boxed}
            healthy={up ? sandbox.health?.[variable] : undefined}
            key={variable}
            onChoose={(next) => void chooseApp(variable, next)}
            onVisit={onVisit}
            port={port}
            variable={variable}
          />
        ))}
      {containers.map((container) => (
        <ServiceRow
          container={container}
          key={container.name}
          onChoose={(next) => void choose(container.name, next)}
          onHalt={() => void halt(container.name)}
          onVisit={onVisit}
          ports={ofService(container.name)}
          up={up}
        />
      ))}
    </Stack>
  );
}
