import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { BindingsRepository } from '../../connections/repositories/bindings.repository';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { LayoutRepository } from '../repositories/layout.repository';

function config(path: string, message: string): Finding {
  return { scope: 'config', path, message };
}

function secret(path: string, message: string): Finding {
  return { scope: 'private', path, message };
}

/** Cada ligação aponta para um agente e uma conta que existem, do mesmo provedor. */
function bindingFindings(
  bindings: Readonly<Record<string, string>>,
  agents: readonly Agent[],
  connections: readonly Connection[],
): Finding[] {
  return Object.entries(bindings).flatMap(([slug, id]) => {
    const agent = agents.find((item) => item.slug === slug);
    const connection = connections.find((item) => item.id === id);
    if (!agent) return [secret('bindings.yaml', `O agente ${slug} não existe (ou não é válido).`)];
    if (!connection)
      return [secret('bindings.yaml', `A conta ${id}, ligada ao agente ${slug}, não existe.`)];
    if (agent.runtime.provider !== connection.provider)
      return [
        secret(
          'bindings.yaml',
          `O agente ${slug} roda no ${agent.runtime.provider}, mas está ligado à conta ${id}, do ${connection.provider}.`,
        ),
      ];
    return [];
  });
}

/** Confere as duas pastas do usuário: a de configuração e a privada, e a ligação entre elas. */
export class ValidateService {
  constructor(
    private readonly layout: LayoutRepository,
    private readonly definitions: DefinitionsRepository,
    private readonly registry: RegistryRepository,
    private readonly bindings: BindingsRepository,
  ) {}

  execute(): Result<{ findings: Finding[] }, AppError> {
    const appearance = this.layout.appearance();
    const strays = this.layout.strays();
    const library = this.definitions.list();
    const connections = this.registry.list();
    const bindings = this.bindings.all();
    const agents = library.ok ? library.value.agents : [];
    const accounts = connections.ok ? connections.value : [];
    return ok({
      findings: [
        ...(appearance.ok ? [] : [config('config/appearance.yaml', appearance.error.message)]),
        ...(strays.ok ? strays.value : []).map((name) =>
          config(
            name,
            'Não pertence à pasta de configuração (só config/, agents/, rooms/ e chats/).',
          ),
        ),
        ...(library.ok ? library.value.invalid : [config('agents', library.error.message)]),
        ...(connections.ok ? [] : [secret('connections.yaml', connections.error.message)]),
        ...(bindings.ok
          ? bindingFindings(bindings.value, agents, accounts)
          : [secret('bindings.yaml', bindings.error.message)]),
      ],
    });
  }
}
