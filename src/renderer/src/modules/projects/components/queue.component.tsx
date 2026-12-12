import type { ReactElement, ReactNode } from 'react';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon, type IconProps } from '../../../design-system/primitives/icon.primitive';
import { StatusItem } from '../../../design-system/primitives/status-item.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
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

/** Uma contagem de dois dígitos: a mais larga que os números guardam (de 0 a 99, a mesma largura). */
const TWO_DIGITS = 99;

/**
 * Um ícone com um número ao lado (quantas rodam, quantas esperam, as baterias que foram), na largura do
 * mais largo que ele pode ter.
 */
function Count({
  icon,
  tone = 'faint',
  value,
  widest,
}: {
  readonly icon: IconProps['name'];
  readonly tone?: IconProps['tone'];
  readonly value: string;
  readonly widest: string;
}): ReactElement {
  return (
    <CountComponent
      mark={<Icon name={icon} size="tiny" tone={tone} />}
      value={value}
      widest={widest}
    />
  );
}

/** Quantas foram, de quantas. */
function ofTotal(done: number, total: number): string {
  return `${String(done)}/${String(total)}`;
}

/** A vez de uma execução na fila. */
function placeOf(place: number): string {
  return `#${String(place)}`;
}

/** Depois do número das que rodam: quantas esperam, as baterias que já foram e as falhas. */
function Counts({ queue }: { readonly queue: Queue }): ReactElement {
  const { queued, suites } = queue;
  const total = suites.passed + suites.failed + suites.pending;
  return (
    <>
      {queued.length > 0 && (
        <Count icon="queued" value={String(queued.length)} widest={String(TWO_DIGITS)} />
      )}
      <Count
        icon="ok"
        tone="positive"
        value={ofTotal(suites.passed + suites.failed, total)}
        widest={ofTotal(total, total)}
      />
      {suites.failed > 0 && (
        <Count
          icon="close"
          tone="danger"
          value={String(suites.failed)}
          widest={String(TWO_DIGITS)}
        />
      )}
    </>
  );
}

/** Uma execução da fila, com as baterias que falharam contadas. */
type Run = Queue['running'][number];

/** Quem pediu a execução: o título do chat, o agente, o id do chat ou a pessoa. */
function whoOf(run: Run, you: string, titleOf: QueueProps['titleOf']): string {
  if (run.requester === null) return you;
  return titleOf?.(run.requester) ?? run.agent ?? run.requester;
}

/** O rosto de quem pediu: a pessoa, o chat (pelo rosto dele) ou, sem saber, um agente qualquer. */
function faceFor(run: Run, faceOf: QueueProps['faceOf']): ReactNode {
  if (run.requester === null) return <Icon name="subscription" size="small" tone="faint" />;
  return faceOf?.(run.requester) ?? <Icon name="agents" size="small" tone="faint" />;
}

/**
 * Uma execução no painel: o rosto e o nome de quem pediu (cortado, inteiro ao passar o mouse) e, à
 * direita, sem encolher, a vez dela ou as baterias.
 */
function RunLine({
  run,
  titleOf,
  faceOf,
}: { readonly run: Run } & Pick<QueueProps, 'titleOf' | 'faceOf'>): ReactElement {
  const wording = useWording();
  const { failed } = run;
  return (
    <Stack align="center" direction="row" gap="small" shrink>
      {faceFor(run, faceOf)}
      <Text inline size="small" whole>
        {whoOf(run, wording.you, titleOf)}
      </Text>
      <Spacer />
      {run.waitsFor === 'machine' && (
        // A pilha tem a largura da marca e não encolhe: só o nome de quem pediu cede o espaço.
        <Stack direction="row" gap="none">
          <Text inline size="small" tone="faint">
            {wording.machineQueue}
          </Text>
        </Stack>
      )}
      {run.status === 'queued' ? (
        <Count icon="queued" value={placeOf(run.ahead + 1)} widest={placeOf(TWO_DIGITS)} />
      ) : (
        <Count
          icon="test"
          tone="accent"
          value={ofTotal(run.results.length, run.suites.length)}
          widest={ofTotal(run.suites.length, run.suites.length)}
        />
      )}
      {failed > 0 && (
        <Count icon="close" tone="danger" value={String(failed)} widest={String(TWO_DIGITS)} />
      )}
    </Stack>
  );
}

/**
 * A fila de testes do projeto escolhido num item da barra de status, sempre à vista: parada, só o
 * frasco e o nome; enquanto algo anda, ao lado, em ícones, quantas rodam, quantas esperam, as baterias que já foram e as falhas, ao
 * vivo. Passar o mouse mostra, em cima, cada execução com o rosto de quem pediu; pressionar abre os
 * testes do projeto.
 */
export function QueueComponent({ project, onOpen, titleOf, faceOf }: QueueProps): ReactElement {
  const wording = useWording();
  const queue = useQueue(project);
  const runs = queue === undefined ? [] : [...queue.running, ...queue.queued];
  if (queue === undefined || runs.length === 0)
    return <StatusItem count={0} icon="lab" label={wording.tests} onPress={onOpen} />;
  const line = wording.queueLine(queue);
  return (
    <HoverCard
      content={
        <Stack align="stretch" gap="small">
          {runs.map((run) => (
            <RunLine faceOf={faceOf} key={run.id} run={run} titleOf={titleOf} />
          ))}
        </Stack>
      }
      layout="item"
      width="wide"
    >
      <StatusItem
        accessory={queue.running.length > 0 ? <Pulsar label={line} /> : undefined}
        count={queue.running.length}
        facts={<Counts queue={queue} />}
        icon="lab"
        label={wording.tests}
        onPress={onOpen}
        spoken={`${wording.tests} ${line}`}
      />
    </HoverCard>
  );
}
