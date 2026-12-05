import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { MAX_SUBAGENTS, type Chat } from '../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { HarnessDescriptor } from '../../../../shared/schemas/harness.schema';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { RuntimeService } from '../../connections/services/runtime.service';

/** A oferta da ferramenta: as contas conectadas e o que ela diz ao modelo. */
export interface Offer {
  readonly accounts: readonly Connection[];
  readonly description: string;
}

/** Um provedor com conta, numa linha: as contas e os modelos. */
function describeProvider(harness: HarnessDescriptor, accounts: readonly Connection[]): string {
  const own = accounts
    .filter((account) => account.provider === harness.id)
    .map((account) => `\`${account.id}\` (${account.label})`);
  const models = harness.models.map((model) => `\`${model.id}\` (${model.name})`).join(', ');
  return `- \`${harness.id}\` (${harness.label}): contas ${own.join(', ')}; modelos ${models}.`;
}

/** O que a ferramenta diz ao modelo: o que ela faz, quando usar e com que provedores e modelos. */
function describe(
  chat: Chat,
  accounts: readonly Connection[],
  harnesses: readonly HarnessDescriptor[],
): string {
  const providers = harnesses.filter((harness) =>
    accounts.some((account) => account.provider === harness.id),
  );
  return [
    'Passa partes do seu trabalho a subagentes e espera todos terminarem: cada um trabalha numa conversa própria, com o contexto limpo, na mesma pasta que você, e o que ele responde volta aqui para você continuar. Use para dividir um trabalho grande em partes independentes, para investigar várias frentes ao mesmo tempo ou para ter a opinião de outro modelo.',
    `Até ${String(MAX_SUBAGENTS)} por chamada, rodando ao mesmo tempo: não dê os mesmos arquivos a dois deles, e não deixe vários rodarem comandos pesados ao mesmo tempo (suítes inteiras de testes, containers, builds), porque a máquina é dividida. Um subagente não chama outros nem delega.`,
    'Eles não veem esta conversa: escreva cada tarefa completa, com os caminhos, o que já foi decidido e o que ele deve devolver. Para mandar mais uma mensagem a um subagente, passe em `conversation` o id que a chamada devolveu.',
    'Esta é a forma de usar subagentes no Verbo ADE: os subagentes próprios do provedor (como a ferramenta Agent do Claude Code) ficam desligados fora das salas, porque somem quando o seu turno termina.',
    `Provedores com conta conectada:\n${providers.map((provider) => describeProvider(provider, accounts)).join('\n')}`,
    `Esta conversa roda no \`${chat.runtime.provider}\`, com \`${chat.runtime.model}\`: sem \`provider\`, o subagente usa o mesmo provedor, modelo, esforço e conta.`,
  ].join('\n\n');
}

/**
 * O que a ferramenta `run_subagents` oferece a uma conversa: as contas conectadas e a descrição, com
 * os harnesses que têm conta (cada um pelo descritor dele) e os modelos de cada um. Sem conta
 * nenhuma, não há o que oferecer.
 */
export class OfferService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly runtimes: RuntimeService,
  ) {}

  execute(chat: Chat): Result<Offer | null, AppError> {
    const accounts = this.registry.list();
    if (!accounts.ok) return accounts;
    if (accounts.value.length === 0) return ok(null);
    return ok({
      accounts: accounts.value,
      description: describe(chat, accounts.value, this.runtimes.descriptors),
    });
  }
}
