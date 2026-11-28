import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { DefinitionsRepository } from '../repositories/definitions.repository';

/**
 * Cria ou atualiza um agente (na pasta de configuração ou na `.verbo` do projeto). Com `scripts`, a
 * pasta `evals/` dele passa a ter exatamente esses arquivos; sem eles, a pasta fica como está. Um eval
 * que aponta para um script que não existe (nem nos dados, nem na pasta) é recusado antes de gravar.
 */
export class SaveService {
  constructor(private readonly definitions: DefinitionsRepository) {}

  execute(
    agent: Agent,
    project?: string,
    scripts?: Readonly<Record<string, string>>,
  ): Result<Agent, AppError> {
    const files =
      scripts === undefined ? this.definitions.scripts(agent.slug, project) : ok({ ...scripts });
    if (!files.ok) return files;
    const missing = (agent.evals ?? [])
      .flatMap((check) => (check.script === undefined ? [] : [check]))
      .find((check) => !((check.script ?? '').slice('evals/'.length) in files.value));
    if (missing !== undefined)
      return fail({
        code: 'missing-script',
        message: `O eval "${missing.name}" aponta para ${missing.script ?? ''}, que não existe na pasta do agente.`,
      });
    const written = this.definitions.write(agent, project);
    if (!written.ok || scripts === undefined) return written;
    const saved = this.definitions.writeScripts(agent.slug, scripts, project);
    return saved.ok ? written : saved;
  }
}
