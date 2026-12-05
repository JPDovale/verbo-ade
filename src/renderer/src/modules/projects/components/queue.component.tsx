import type { ReactElement, ReactNode } from 'react';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon, type IconProps } from '../../../design-system/primitives/icon.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useQueue, type Queue } from '../hooks/use-queue.hook';
import { useWording } from '../hooks/use-wording.hook';
import { CountComponent } from './count.component';

export interface QueueProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Abre os testes do projeto. */
  readonly onOpen: () => void;
  /** O título do chat que pediu, quando se sabe. */
  readonly titleOf?: ((chat: string) => string | undefined) | undefined;
  /** O rosto do chat que pediu (o mascote do agente, a marca do provedor), quando se sabe. */
  readonly faceOf?: ((chat: string) => ReactNode) | undefined;
}

/** Um ícone com um número ao lado (quantas rodam, quantas esperam, as baterias que foram). */
function Count({
  icon,
  tone = 'faint',
  value,
}: {
  readonly icon: IconProps['name'];
  readonly tone?: IconProps['tone'];
  readonly value: string;
}): ReactElement {
  return <CountComponent mark={<Icon name={icon} size="tiny" tone={tone} />} value={value} />;
}

/** As baterias que já foram (passaram ou falharam), de quantas. */
function doneOf({ passed, failed, pending }: Queue['suites']): string {
  return `${String(passed + failed)}/${String(passed + failed + pending)}`;
}

/** Embaixo do nome: quantas rodam, quantas esperam, as baterias que já foram e as falhas. */
function Counts({ queue }: { readonly queue: Queue }): ReactElement {
  const { running, queued, suites } = queue;
  return (
    <>
      {running.length > 0 && <Count icon="test" tone="accent" value={String(running.length)} />}
      {queued.length > 0 && <Count icon="queued" value={String(queued.length)} />}
      <Count icon="ok" tone="positive" value={doneOf(suites)} />
      {suites.failed > 0 && <Count icon="close" tone="danger" value={String(suites.failed)} />}
    </>
  );
}

/** Quem pediu a execução: o título do chat, o agente, o id do chat ou a pessoa. */
function whoOf(run: TestRun, you: string, titleOf: QueueProps['titleOf']): string {
  if (run.requester === null) return you;
  return titleOf?.(run.requester) ?? run.agent ?? run.requester;
}

/** O rosto de quem pediu: a pessoa, o chat (pelo rosto dele) ou, sem saber, um agente qualquer. */
function faceFor(run: TestRun, faceOf: QueueProps['faceOf']): ReactNode {
  if (run.requester === null) return <Icon name="subscription" size="small" tone="faint" />;
  return faceOf?.(run.requester) ?? <Icon name="agents" size="small" tone="faint" />;
}

/** Uma execução no painel: o rosto e o nome de quem pediu e, à direita, a vez dela ou as baterias. */
function Run({
  run,
  titleOf,
  faceOf,
}: { readonly run: TestRun } & Pick<QueueProps, 'titleOf' | 'faceOf'>): ReactElement {
  const wording = useWording();
  const failed = run.results.filter(
    (result) => result.status === 'failed' || result.status === 'timeout',
  ).length;
  return (
    <Stack align="center" direction="row" gap="small">
      {faceFor(run, faceOf)}
      <Text inline size="small">
        {whoOf(run, wording.you, titleOf)}
      </Text>
      <Spacer />
      {run.status === 'queued' ? (
        <Count icon="queued" value={`#${String(run.ahead + 1)}`} />
      ) : (
        <Count
          icon="test"
          tone="accent"
          value={`${String(run.results.length)}/${String(run.suites.length)}`}
        />
      )}
      {failed > 0 && <Count icon="close" tone="danger" value={String(failed)} />}
    </Stack>
  );
}

/**
 * A fila de testes de um projeto num item da barra lateral, do tamanho de um chat, embaixo do nome
 * dele, só enquanto algo anda: o frasco e, embaixo, em ícones, quantas rodam, quantas esperam, as
 * baterias que já foram e as falhas, ao vivo. Passar o mouse mostra, da largura do item, cada execução
 * com o rosto de quem pediu; pressionar abre os testes do projeto.
 */
export function QueueComponent({
  project,
  onOpen,
  titleOf,
  faceOf,
}: QueueProps): ReactElement | null {
  const wording = useWording();
  const queue = useQueue(project);
  if (queue === undefined) return null;
  const runs = [...queue.running, ...queue.queued];
  if (runs.length === 0) return null;
  const line = wording.queueLine(queue);
  return (
    <HoverCard
      content={
        <Stack align="stretch" gap="small">
          {runs.map((run) => (
            <Run faceOf={faceOf} key={run.id} run={run} titleOf={titleOf} />
          ))}
        </Stack>
      }
      layout="stretch"
      width="anchor"
    >
      <NavItem
        accessory={queue.running.length > 0 ? <Pulsar label={line} /> : undefined}
        active={false}
        facts={<Counts queue={queue} />}
        height="roomy"
        label={wording.tests}
        leading={<Icon name="lab" size="medium" tone="faint" />}
        onPress={onOpen}
        spoken={`${wording.tests} ${line}`}
      />
    </HoverCard>
  );
}
