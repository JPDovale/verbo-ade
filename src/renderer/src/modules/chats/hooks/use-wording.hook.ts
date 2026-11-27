import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da seção Chats. */
export interface Wording {
  readonly newChat: string;
  readonly untitled: string;
  readonly chatsFailed: string;
  readonly chatFailed: string;
  readonly starterTitle: string;
  readonly starterHint: string;
  readonly account: string;
  readonly accountHint: string;
  readonly chooseAccount: string;
  readonly noAccounts: string;
  /** Sem conta do provedor do modelo escolhido. */
  readonly noProviderAccount: string;
  readonly unlinked: string;
  readonly message: string;
  readonly messageHint: string;
  readonly send: string;
  readonly stop: string;
  readonly attach: string;
  readonly removeImage: (name: string) => string;
  readonly removeChat: string;
  readonly working: string;
  readonly output: string;
  readonly hideOutput: string;
  readonly loading: string;
  readonly fileFailed: string;
}

const EN: Wording = {
  newChat: 'New chat',
  untitled: 'Untitled chat',
  chatsFailed: 'Could not read the chats.',
  chatFailed: 'Could not read this chat.',
  starterTitle: 'A chat of its own',
  starterHint:
    'Talk straight to Claude Code or Codex, without an agent. The whole history is saved in ~/.imago/chats.',
  account: 'Account',
  accountHint: 'An account of the provider of the model: the chat runs in its workspace.',
  chooseAccount: 'Choose an account',
  noAccounts: 'Connect an account in Settings to start a chat.',
  noProviderAccount:
    'No account of this provider yet: connect one in Settings or pick another model.',
  unlinked: 'This chat has no account on this machine.',
  message: 'Message',
  messageHint: 'Ask anything… (Ctrl+Enter sends)',
  send: 'Send',
  stop: 'Stop',
  attach: 'Attach images',
  removeImage: (name) => `Remove ${name}`,
  removeChat: 'Delete chat',
  working: 'Working…',
  output: 'Full output',
  hideOutput: 'Hide output',
  loading: 'Loading…',
  fileFailed: 'Could not read the file.',
};

const PT: Wording = {
  newChat: 'Novo chat',
  untitled: 'Chat sem título',
  chatsFailed: 'Não deu para ler os chats.',
  chatFailed: 'Não deu para ler este chat.',
  starterTitle: 'Um chat avulso',
  starterHint:
    'Converse direto com o Claude Code ou o Codex, sem agente. O histórico inteiro fica em ~/.imago/chats.',
  account: 'Conta',
  accountHint: 'Uma conta do provedor do modelo: o chat roda na pasta de trabalho dela.',
  chooseAccount: 'Escolha uma conta',
  noAccounts: 'Conecte uma conta em Configurações para começar um chat.',
  noProviderAccount:
    'Nenhuma conta deste provedor ainda: conecte uma em Configurações ou escolha outro modelo.',
  unlinked: 'Este chat não tem conta nesta máquina.',
  message: 'Mensagem',
  messageHint: 'Pergunte qualquer coisa… (Ctrl+Enter envia)',
  send: 'Enviar',
  stop: 'Parar',
  attach: 'Anexar imagens',
  removeImage: (name) => `Tirar ${name}`,
  removeChat: 'Apagar chat',
  working: 'Trabalhando…',
  output: 'Saída completa',
  hideOutput: 'Esconder saída',
  loading: 'Carregando…',
  fileFailed: 'Não deu para ler o arquivo.',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos da seção Chats, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
