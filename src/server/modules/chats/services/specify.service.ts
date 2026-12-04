import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { ExecutionSpec, SpecVersion } from '../../../../shared/schemas/spec.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { SpecsRepository } from '../repositories/specs.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { SpecService } from './spec.service';

const writeInput = z.object({
  content: z
    .string()
    .min(1)
    .describe(
      'A spec inteira, em Markdown: cada gravação é uma versão completa, nunca um trecho ou um diff.',
    ),
  note: z
    .string()
    .min(1)
    .optional()
    .describe(
      'O que mudou desde a versão anterior, em uma frase (o que a triagem pediu para ajustar, por exemplo).',
    ),
});

/** Onde a spec da execução está agora, para a descrição (nada quando ainda não há). */
function currentOf(spec: Result<ExecutionSpec | null, AppError>): string {
  if (!spec.ok || spec.value === null) return 'Esta execução ainda não tem spec.';
  const { path, version, versions } = spec.value;
  const last = versions.at(-1);
  const when = last === undefined ? '' : `, de ${last.at}`;
  return `A spec desta execução está em ${path} (versão ${String(version)}${when}): leia o arquivo.`;
}

/**
 * A ferramenta `write_spec` dos agentes de uma execução num projeto: grava a spec da tarefa na pasta
 * do chat raiz da execução, no estado do Verbo ADE (nada no repositório, nada em `/tmp`), e devolve o
 * caminho estável dela, que os outros agentes leem. Cada gravação é uma versão nova; as anteriores
 * ficam (a interface mostra todas), e o `open_pull_request` leva a atual no pull request.
 */
export class SpecifyService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly specs: SpecsRepository,
    private readonly spec: SpecService,
    private readonly clock: ClockProvider,
  ) {}

  execute(chat: Chat): AppTool | null {
    if (chat.project === undefined || chat.subject?.kind !== 'agent') return null;
    const agent = chat.subject.slug;
    return {
      name: 'write_spec',
      description: [
        'Grava a spec da tarefa desta execução no Verbo ADE (fora do repositório: nunca entra no diff) e devolve o caminho estável dela, que não muda entre as versões e sobrevive a um reboot. Os outros agentes da execução leem esse arquivo: passe a eles só o caminho, nunca a spec colada. Para ajustar, grave a spec inteira de novo, com o que mudou em note: as versões anteriores ficam guardadas, e o pull request aberto pelo open_pull_request leva a atual.',
        currentOf(this.spec.execute({ id: chat.id })),
      ].join('\n\n'),
      input: writeInput,
      start: (input) => {
        const parsed = writeInput.safeParse(input);
        if (!parsed.success) return Promise.resolve('Diga a spec inteira, em Markdown (content).');
        return Promise.resolve(this.written(chat.id, agent, parsed.data));
      },
    };
  }

  /** O aviso de que a spec não mudou, quando o texto é o da última versão (senão, `null`). */
  private unchanged(root: string, last: SpecVersion, content: string): string | null {
    const current = this.specs.text(root, last.version);
    const path = this.specs.path(root);
    if (!current.ok || !path.ok || current.value !== content) return null;
    return `A spec não mudou: segue em ${path.value} (versão ${String(last.version)}).`;
  }

  /** Grava a versão nova (ou diz que nada mudou): o que volta ao modelo. */
  private written(id: string, agent: string, input: z.infer<typeof writeInput>): string {
    const root = this.transcripts.root(id);
    if (!root.ok) return `A spec não foi gravada: ${root.error.message}`;
    const versions = this.specs.versions(root.value.id);
    if (!versions.ok) return `A spec não foi gravada: ${versions.error.message}`;
    const last = versions.value.at(-1);
    const same = last === undefined ? null : this.unchanged(root.value.id, last, input.content);
    if (same !== null) return same;
    const at = this.clock.now();
    if (!at.ok) return `A spec não foi gravada: ${at.error.message}`;
    const version = (last?.version ?? 0) + 1;
    const saved = this.specs.save(root.value.id, input.content, {
      version,
      at: at.value,
      chat: id,
      agent,
      ...(input.note === undefined ? {} : { note: input.note }),
    });
    if (!saved.ok) return `A spec não foi gravada: ${saved.error.message}`;
    return `Spec gravada (versão ${String(version)}) em ${saved.value}\nEsse caminho não muda entre as versões: passe-o aos outros agentes da execução.`;
  }
}
