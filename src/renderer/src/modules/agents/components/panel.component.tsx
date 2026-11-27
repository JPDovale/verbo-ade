import { useState, type ReactElement } from 'react';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Layout } from '../../../design-system/primitives/layout.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Panel } from '../../../design-system/primitives/panel.primitive';
import { Sidebar } from '../../../design-system/primitives/sidebar.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useDraft, type DraftEditor } from '../hooks/use-draft.hook';
import { useLibrary } from '../hooks/use-library.hook';
import { AgentComponent } from './agent.component';
import { CreatorComponent } from './creator.component';

/** Um agente na barra: o mascote, o nome e, se o nome não for ele, o codinome. */
function Entry({
  agent,
  active,
  onPress,
}: {
  readonly agent: Agent;
  readonly active: boolean;
  readonly onPress: () => void;
}): ReactElement {
  return (
    <NavItem
      active={active}
      detail={agent.codename === agent.name ? undefined : agent.codename}
      label={agent.name}
      leading={
        <Mascot
          color={agent.avatar?.color ?? 'yellow'}
          shape={agent.avatar?.shape ?? 'classic'}
          size="small"
        />
      }
      onPress={onPress}
    />
  );
}

interface BarProps {
  readonly agents: readonly Agent[];
  /** O agente aberto, destacado (nenhum enquanto cria). */
  readonly open: string | undefined;
  /** O rascunho, no topo da barra, enquanto cria. */
  readonly draft: DraftEditor['draft'] | undefined;
  readonly onNew: () => void;
  readonly onOpen: (slug: string) => void;
}

/** A barra: o título com o "+" de criar, o rascunho (criando) e os agentes. */
function Bar({ agents, open, draft, onNew, onOpen }: BarProps): ReactElement {
  const text = useText();
  return (
    <Sidebar
      action={
        <IconButton
          disabled={draft !== undefined}
          icon="add"
          label={text.newAgent}
          onPress={onNew}
          shape="small"
        />
      }
      label={text.agents}
      title={text.agents}
    >
      {draft && (
        <NavItem
          active
          detail={text.draft}
          label={draft.name.trim() || draft.codename || text.newAgent}
          leading={<Mascot color={draft.color} shape={draft.shape} size="small" />}
          onPress={() => {}}
        />
      )}
      {agents.map((agent) => (
        <Entry
          active={agent.slug === open}
          agent={agent}
          key={agent.slug}
          onPress={() => onOpen(agent.slug)}
        />
      ))}
    </Sidebar>
  );
}

/** O agente aberto: o escolhido, ou o primeiro até escolher um. */
function opened(agents: readonly Agent[], selected: string): Agent | undefined {
  return agents.find((agent) => agent.slug === selected) ?? agents[0];
}

/**
 * A seção Agentes: a barra com o "+" de criar e os agentes, e, ao lado, o agente aberto ou a criação
 * de um novo, na própria tela. Sem nenhum agente, a seção já abre na criação do primeiro; criando,
 * o rascunho aparece na barra, com o mascote e o nome que ele vai ganhando.
 */
export function PanelComponent({
  random,
}: {
  readonly random?: (() => number) | undefined;
}): ReactElement {
  const text = useText();
  const { state, create } = useLibrary();
  const agents = state.status === 'ready' ? state.agents : [];
  const editor = useDraft(agents, random);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState('');
  const first = state.status === 'ready' && agents.length === 0;
  const drafting = creating || first;
  const current = drafting ? undefined : opened(agents, selected);
  return (
    <Layout variant="workspace">
      <Bar
        agents={agents}
        draft={drafting ? editor.draft : undefined}
        onNew={() => {
          editor.restart();
          setCreating(true);
        }}
        onOpen={(slug) => {
          setCreating(false);
          setSelected(slug);
        }}
        open={current?.slug}
      />
      <Panel>
        {state.status === 'failed' && <Text tone="danger">{text.agentsFailed}</Text>}
        {drafting && (
          <CreatorComponent
            editor={editor}
            first={first}
            onCancel={() => setCreating(false)}
            onCreate={async (agent) => {
              const failure = await create(agent);
              if (!failure) {
                setCreating(false);
                setSelected(agent.slug);
              }
              return failure;
            }}
          />
        )}
        {current && <AgentComponent agent={current} />}
      </Panel>
    </Layout>
  );
}
