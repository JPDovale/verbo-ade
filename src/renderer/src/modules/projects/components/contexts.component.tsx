import { Fragment, type ReactElement, type ReactNode } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { GroupLabel } from '../../../design-system/primitives/group-label.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { Tab } from '../../../design-system/primitives/tab.primitive';
import type { Project } from '../../../../../shared/schemas/project.schema';
import type { Machine, Fleet } from '../../machines/hooks/use-fleet.hook';
import { useSignal } from '../../machines/hooks/use-signal.hook';
import type { Contexts } from '../hooks/use-contexts.hook';
import { useElsewhere } from '../hooks/use-elsewhere.hook';
import type { Place } from '../hooks/use-place.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface ContextsProps {
  /**
   * O lugar e os contextos da máquina em foco. Sem eles (a máquina em foco está sem conexão, e nada
   * dela é lido), o grupo dela fica só com o nome, e os das outras continuam levando a elas.
   */
  readonly place?: Place | undefined;
  readonly contexts?: Contexts | undefined;
  /** O sinal do estado mais urgente dos chats de um contexto (pela chave), se algum. */
  readonly markOf?: ((key: string) => ReactNode) | undefined;
  /** Os contextos em que um agente mexeu no navegador desde a última vez que a pessoa os abriu. */
  readonly browsing?: readonly string[] | undefined;
  /** As máquinas desta interface: com remotas ligadas, a faixa ganha um grupo por máquina. */
  readonly machines?: Pick<Fleet, 'list' | 'several' | 'focused' | 'focus'> | undefined;
  /** Leva às Configurações → Máquinas (o toque numa aba de uma máquina sem conexão). */
  readonly onManage?: (() => void) | undefined;
}

/**
 * As abas da máquina em foco: a Pessoal, fixa e primeira, e uma por projeto aberto que não é pasta de
 * outro; a do contexto atual destacada, as outras com o sinal do que pede a pessoa nelas; e o + que
 * abre uma pasta como um contexto novo. Enquanto os projetos não chegam, nada.
 */
function Own({
  place,
  contexts,
  markOf,
  browsing = [],
}: Pick<ContextsProps, 'markOf' | 'browsing'> & {
  readonly place: Place;
  readonly contexts: Contexts;
}): ReactElement {
  const wording = useWording();
  if (place.loading) return <></>;
  return (
    <>
      {contexts.list.map(({ key, project }) => {
        const current = key === place.key;
        return (
          <Tab
            active={current}
            icon={project ? 'folder' : 'chats'}
            key={key}
            label={project?.name ?? wording.personal}
            mark={
              !current && (
                <>
                  {markOf?.(key)}
                  {browsing.includes(key) && <Dot label={wording.browsing} tone="info" />}
                </>
              )
            }
            onPress={() => place.choose(key === '' ? undefined : key)}
          />
        );
      })}
      <IconButton
        icon="add"
        label={wording.newContext}
        onPress={() => place.open(wording.newContext)}
        shape="tiny"
      />
    </>
  );
}

/**
 * As abas de uma máquina que não está em foco: a Pessoal e os projetos abertos nela, só com o nome e
 * o ícone, e o + dela. Tocar numa troca o foco para a máquina e escolhe aquele contexto lá (o +,
 * pede a pasta de um projeto novo lá). Sem conexão, as abas ficam apagadas e o toque leva às
 * Configurações → Máquinas, onde se vê o que falta.
 */
function Elsewhere({
  machine,
  projects,
  onEnter,
  onManage,
}: {
  readonly machine: Machine;
  readonly projects: readonly Project[];
  readonly onEnter: NonNullable<ContextsProps['machines']>['focus'];
  readonly onManage: () => void;
}): ReactElement {
  const wording = useWording();
  const reachable = machine.state === 'connected';
  const keys = ['', ...projects.flatMap((one) => (one.primary === undefined ? [one.path] : []))];
  return (
    <>
      {keys.map((key) => (
        <Tab
          active={false}
          dim={!reachable}
          fit
          icon={key === '' ? 'chats' : 'folder'}
          key={key}
          label={projects.find((one) => one.path === key)?.name ?? wording.personal}
          onPress={() => (reachable ? onEnter(machine.id, { kind: 'context', key }) : onManage())}
        />
      ))}
      <IconButton
        icon="add"
        label={wording.newContextOn(machine.name)}
        onPress={() => (reachable ? onEnter(machine.id, { kind: 'open' }) : onManage())}
        shape="tiny"
      />
    </>
  );
}

/**
 * A faixa de contextos, logo depois da marca na barra de título: a aba Pessoal, fixa e primeira, e
 * uma aba por projeto aberto que não é pasta de outro, na ordem em que foram abertos; a do contexto
 * atual fica destacada, e tocar numa troca o contexto (a barra lateral e as janelas passam a ser as
 * dele). As outras mostram o sinal do que pede a pessoa nelas (uma aprovação, uma pergunta, um chat
 * terminado sem ser visto) e se um agente delas mexeu no navegador. O + abre uma pasta como um
 * contexto novo. Nenhuma aba se fecha por aqui. Enquanto os projetos não chegam, a faixa espera.
 *
 * Com máquinas remotas ligadas, a faixa tem um grupo por máquina, na ordem delas, separados por uma
 * divisória: cada um começa com o nome da máquina e o ponto do estado da conexão, e traz as abas e o
 * + dela. O grupo da máquina em foco é o de sempre; os das outras mostram só o nome e o ícone de cada
 * contexto. Com só a máquina local, nada disso aparece.
 */
export function ContextsComponent({
  place,
  contexts,
  markOf,
  browsing,
  machines,
  onManage = () => {},
}: ContextsProps): ReactElement {
  const wording = useWording();
  const signal = useSignal();
  const grouped = machines?.several === true;
  const others = grouped ? machines.list.filter((machine) => machine.id !== machines.focused) : [];
  const elsewhere = useElsewhere(
    others.map((machine) => machine.id),
    others.filter((machine) => machine.state === 'connected').map((machine) => machine.id),
  );
  const own = place !== undefined && contexts !== undefined && (
    <Own browsing={browsing} contexts={contexts} markOf={markOf} place={place} />
  );
  if (!grouped)
    return place === undefined || place.loading ? (
      <></>
    ) : (
      <Strip label={wording.contexts} variant="title">
        {own}
      </Strip>
    );
  return (
    <Strip label={wording.contexts} variant="title">
      {machines.list.map((machine, index) => (
        <Fragment key={machine.id}>
          <GroupLabel
            active={machine.id === machines.focused}
            divided={index > 0}
            label={machine.name}
            mark={<Dot {...signal(machine.state)} />}
          />
          {machine.id === machines.focused ? (
            own
          ) : (
            <Elsewhere
              machine={machine}
              onEnter={machines.focus}
              onManage={onManage}
              projects={elsewhere(machine.id) ?? []}
            />
          )}
        </Fragment>
      ))}
    </Strip>
  );
}
