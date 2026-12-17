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
  /**
   * O sinal do estado mais urgente dos chats de um contexto de uma máquina fora de foco (pela máquina
   * e pela chave), se algum: o mesmo sinal que a aba teria com ela em foco.
   */
  readonly markOn?: ((machine: string, key: string) => ReactNode) | undefined;
  /** O sinal do estado mais urgente entre os contextos de uma máquina (pelo id), se algum. */
  readonly machineMarkOf?: ((machine: string) => ReactNode) | undefined;
  /** Os contextos em que um agente mexeu no navegador desde a última vez que a pessoa os abriu. */
  readonly browsing?: readonly string[] | undefined;
  /**
   * As máquinas desta interface: com remotas ligadas, a faixa ganha um grupo por máquina. Enquanto o
   * foco troca (`focused` `undefined`), a para onde ele vai (`arriving`) fica destacada, com a aba do
   * contexto pedido (`entry`).
   */
  readonly machines?:
    Pick<Fleet, 'list' | 'several' | 'focused' | 'arriving' | 'entry' | 'focus'> | undefined;
  /** Leva às Configurações → Máquinas (o toque numa aba de uma máquina sem conexão). */
  readonly onManage?: (() => void) | undefined;
}

/** Um contexto da faixa: a chave (a Pessoal, `''`; um projeto, o caminho) e o projeto dele. */
interface Listed {
  readonly key: string;
  readonly project: Project | undefined;
}

/**
 * Os contextos de uma máquina a partir dos projetos abertos nela (a listagem `remotes:projects`): a
 * Pessoal e um por projeto que não é pasta de outro, como os do lugar em foco.
 */
function listedOf(projects: readonly Project[]): readonly Listed[] {
  return [
    { key: '', project: undefined },
    ...projects
      .filter((one) => one.primary === undefined)
      .map((one) => ({ key: one.path, project: one })),
  ];
}

/**
 * As abas da máquina em foco: a Pessoal, fixa e primeira, e uma por projeto aberto que não é pasta de
 * outro; a do contexto atual destacada, as outras com o sinal do que pede a pessoa nelas; e o + que
 * abre uma pasta como um contexto novo. Enquanto os projetos do lugar não chegam (a máquina acabou de
 * entrar em foco), as abas são as que a faixa já mostrava dela, da listagem dela (`listed`), com o
 * contexto pedido destacado: só o destaque muda, nada pula. Sem a listagem também, nada.
 */
function Own({
  place,
  contexts,
  listed,
  markOf,
  browsing = [],
}: Pick<ContextsProps, 'markOf' | 'browsing'> & {
  readonly place: Place;
  readonly contexts: Contexts;
  readonly listed: readonly Project[] | undefined;
}): ReactElement {
  const wording = useWording();
  const list = place.loading ? listed && listedOf(listed) : contexts.list;
  if (list === undefined) return <></>;
  return (
    <>
      {list.map(({ key, project }) => {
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
 * As abas de uma máquina que não está em foco: a Pessoal e os projetos abertos nela, com o nome, o
 * ícone e o sinal do que pede a pessoa em cada uma (da mesma largura que teriam em foco), e o + dela.
 * Tocar numa troca o foco para a máquina e escolhe aquele contexto lá (o +, pede a pasta de um projeto
 * novo lá). Sem conexão, as abas ficam apagadas e sem sinal, e o toque leva às Configurações →
 * Máquinas, onde se vê o que falta. Enquanto o foco vai para ela, a aba do contexto pedido (`chosen`)
 * fica destacada, sem sinal, como a atual da máquina em foco.
 */
function Elsewhere({
  machine,
  projects,
  chosen,
  markOn,
  onEnter,
  onManage,
}: Pick<ContextsProps, 'markOn'> & {
  readonly machine: Machine;
  readonly projects: readonly Project[];
  readonly chosen: string | undefined;
  readonly onEnter: NonNullable<ContextsProps['machines']>['focus'];
  readonly onManage: () => void;
}): ReactElement {
  const wording = useWording();
  const reachable = machine.state === 'connected';
  return (
    <>
      {listedOf(projects).map(({ key, project }) => (
        <Tab
          active={key === chosen}
          dim={!reachable}
          icon={project ? 'folder' : 'chats'}
          key={key}
          label={project?.name ?? wording.personal}
          mark={reachable && key !== chosen && markOn?.(machine.id, key)}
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
 * + dela. O grupo da máquina em foco é o de sempre; os das outras mostram o nome, o ícone e o sinal de
 * cada contexto, e o rótulo deles, ao lado do ponto, o sinal mais urgente da máquina (uma máquina sem
 * conexão não mostra sinal nenhum). Com só a máquina local, nada disso aparece. A faixa mantém a forma numa troca de máquina:
 * toda aba tem a mesma largura em foco ou fora; durante a troca (sem `place`, a moldura entre uma
 * árvore e outra), todos os grupos são de fora, e o de destino fica destacado, com a aba pedida; e o
 * grupo que entra em foco mostra as abas que já mostrava até os projetos dele chegarem. Trocar só move
 * o destaque.
 */
export function ContextsComponent({
  place,
  contexts,
  markOf,
  markOn,
  machineMarkOf,
  browsing,
  machines,
  onManage = () => {},
}: ContextsProps): ReactElement {
  const wording = useWording();
  if (machines?.several === true)
    return (
      <Groups
        browsing={browsing}
        contexts={contexts}
        machineMarkOf={machineMarkOf}
        machines={machines}
        markOf={markOf}
        markOn={markOn}
        onManage={onManage}
        place={place}
      />
    );
  if (place === undefined || contexts === undefined || place.loading) return <></>;
  return (
    <Strip label={wording.contexts} variant="title">
      <Own
        browsing={browsing}
        contexts={contexts}
        listed={undefined}
        markOf={markOf}
        place={place}
      />
    </Strip>
  );
}

/**
 * A faixa com máquinas remotas: um grupo por máquina, com o rótulo dela e as abas, as da em foco
 * (`Own`) ou as de fora (`Elsewhere`). Lê a listagem de cada máquina mostrada com abas: as de fora e,
 * com o lugar dela (a árvore dela está montada), a em foco, para as abas dela enquanto o lugar carrega;
 * a em foco sem lugar (sem conexão) não é lida. Durante a troca, o destino (`arriving`) fica
 * destacado, com a aba do contexto pedido. O rótulo de cada grupo não destacado (o de uma máquina fora
 * de foco) leva, se ela está conectada, o sinal mais urgente dela.
 */
function Groups({
  place,
  contexts,
  markOf,
  markOn,
  machineMarkOf,
  browsing,
  machines,
  onManage,
}: Omit<ContextsProps, 'machines' | 'onManage'> & {
  readonly machines: NonNullable<ContextsProps['machines']>;
  readonly onManage: () => void;
}): ReactElement {
  const wording = useWording();
  const signal = useSignal();
  const read = machines.list.filter(
    (machine) => machine.id !== machines.focused || place !== undefined,
  );
  const elsewhere = useElsewhere(
    read.map((machine) => machine.id),
    read.filter((machine) => machine.state === 'connected').map((machine) => machine.id),
  );
  const { entry } = machines;
  const chosen = entry?.kind === 'context' ? entry.key : undefined;
  const own = place !== undefined && contexts !== undefined && (
    <Own
      browsing={browsing}
      contexts={contexts}
      listed={elsewhere(machines.focused ?? '')}
      markOf={markOf}
      place={place}
    />
  );
  return (
    <Strip label={wording.contexts} variant="title">
      {machines.list.map((machine, index) => {
        const active = machine.id === (machines.focused ?? machines.arriving);
        const marked = !active && machine.state === 'connected' && machineMarkOf?.(machine.id);
        return (
          <Fragment key={machine.id}>
            <GroupLabel
              active={active}
              divided={index > 0}
              label={machine.name}
              mark={
                <>
                  <Dot {...signal(machine.state)} />
                  {marked}
                </>
              }
            />
            {machine.id === machines.focused ? (
              own
            ) : (
              <Elsewhere
                chosen={machine.id === machines.arriving ? chosen : undefined}
                machine={machine}
                markOn={markOn}
                onEnter={machines.focus}
                onManage={onManage}
                projects={elsewhere(machine.id) ?? []}
              />
            )}
          </Fragment>
        );
      })}
    </Strip>
  );
}
