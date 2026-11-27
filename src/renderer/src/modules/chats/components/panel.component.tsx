import { useState, type ReactElement } from 'react';
import { Window } from '../../../design-system/patterns/window.pattern';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import { useLibrary } from '../hooks/use-library.hook';
import { useConversation, type Conversation, type Message } from '../hooks/use-conversation.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ComposerComponent } from './composer.component';
import { ConversationComponent } from './conversation.component';
import { SidebarComponent } from './sidebar.component';
import { StarterComponent } from './starter.component';
import { useDraft } from '../../agents/hooks/use-draft.hook';

/** O cabeçalho da janela: o chat aberto (a marca do provedor, o título e apagar) ou o chat novo. */
function Heading({
  chat,
  onRemove,
}: {
  readonly chat: Chat | undefined;
  readonly onRemove: (id: string) => void;
}): ReactElement {
  const wording = useWording();
  if (!chat) return <Text inline>{wording.newChat}</Text>;
  return (
    <>
      <Brand name={chat.runtime.provider} size="small" />
      <Text inline>{chat.title.trim() || wording.untitled}</Text>
      <Text inline size="small" tone="faint">
        {chat.runtime.model}
      </Text>
      <Spacer />
      <IconButton
        icon="remove"
        label={wording.removeChat}
        onPress={() => onRemove(chat.id)}
        shape="small"
        tone="danger"
      />
    </>
  );
}

/** O conteúdo do chat aberto: o histórico (ou como ele está chegando) e o aviso de conta faltando. */
function Opened({ conversation }: { readonly conversation: Conversation }): ReactElement {
  const wording = useWording();
  const { state, running } = conversation;
  if (state.status === 'failed') return <Text tone="danger">{wording.chatFailed}</Text>;
  if (state.status !== 'ready')
    return (
      <Text size="small" tone="faint">
        {wording.loading}
      </Text>
    );
  const { chat, events, connection } = state.history;
  return (
    <>
      <ConversationComponent chat={chat.id} events={events} running={running} />
      {connection === null && (
        <Text size="small" tone="danger">
          {wording.unlinked}
        </Text>
      )}
    </>
  );
}

/** Se dá para mandar uma mensagem: o chat aberto tem conta nesta máquina; o novo, uma conta escolhida. */
function canSend(
  opened: string | undefined,
  conversation: Conversation,
  account: string | undefined,
): boolean {
  if (opened === undefined) return account !== undefined;
  return conversation.state.status === 'ready' && conversation.state.history.connection !== null;
}

/** O chat aberto: o do histórico (que já traz o título novo enquanto o turno roda) ou o da lista. */
function openedChat(
  opened: string | undefined,
  conversation: Conversation,
  list: readonly Chat[],
): Chat | undefined {
  if (opened === undefined) return undefined;
  const { state } = conversation;
  if (state.status === 'ready' && state.history.chat.id === opened) return state.history.chat;
  return list.find((chat) => chat.id === opened);
}

/** As contas desta máquina, quando chegaram. */
function accountsOf(state: ReturnType<typeof useConnections>['state']): readonly Connection[] {
  return state.status === 'ready' ? state.connections : [];
}

/**
 * A seção Chats: a barra lateral (os chats, que pode ser recolhida) e a janela do chat aberto, com a
 * caixa de mensagem presa embaixo. Sem chat aberto, a janela começa um chat novo: o modelo, o esforço, a
 * conta do provedor e as permissões escolhidos, e a primeira mensagem, que cria o chat e o abre.
 */
export function PanelComponent({
  collapsed,
  onConnect,
}: {
  readonly collapsed: boolean;
  /** Leva às conexões das configurações, para conectar um provedor. */
  readonly onConnect: () => void;
}): ReactElement {
  const wording = useWording();
  const chats = useLibrary();
  const accounts = accountsOf(useConnections().state);
  const [opened, setOpened] = useState<string>();
  const [choice, setChoice] = useState<string>();
  const editor = useDraft(
    [],
    undefined,
    accounts.map((connection) => connection.provider),
  );
  const conversation = useConversation(opened);
  const list = chats.state.status === 'ready' ? chats.state.chats : [];
  const usable = accounts.filter((connection) => connection.provider === editor.runtime?.provider);
  const account = usable.find((connection) => connection.id === choice)?.id ?? usable[0]?.id;
  const send = async (message: Message): Promise<AppError | undefined> => {
    if (opened !== undefined) return conversation.send(message).finally(chats.reload);
    if (account === undefined || editor.runtime === undefined)
      return { code: 'no-account', message: wording.noAccounts };
    const created = await chats.create(account, editor.runtime);
    if (!created.ok) return created.error;
    setOpened(created.value.id);
    return conversation.send(message, created.value.id).finally(chats.reload);
  };
  return (
    <>
      {!collapsed && (
        <SidebarComponent
          chats={list}
          onNew={() => {
            editor.restart();
            setOpened(undefined);
          }}
          onOpen={setOpened}
          opened={opened}
        />
      )}
      <Window
        footer={
          <ComposerComponent
            disabled={!canSend(opened, conversation, account)}
            onSend={send}
            onStop={() => void conversation.stop()}
            running={conversation.running}
          />
        }
        header={
          <Heading
            chat={openedChat(opened, conversation, list)}
            onRemove={(id) => {
              setOpened(undefined);
              void chats.remove(id);
            }}
          />
        }
      >
        {chats.state.status === 'failed' && <Text tone="danger">{wording.chatsFailed}</Text>}
        {opened === undefined && (
          <StarterComponent
            connections={usable}
            editor={editor}
            onChoose={setChoice}
            onConnect={onConnect}
            selected={account}
          />
        )}
        {opened !== undefined && <Opened conversation={conversation} />}
      </Window>
    </>
  );
}
