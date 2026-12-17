import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import { runtimeSchema } from './harness.schema';
import { mcpAccessSchema } from './mcp.schema';
import { avatarFromShape, avatarSchema, codenameSchema } from './star.schema';

/** Um identificador legível e estável: o nome do arquivo de um agente, o id de uma conta. */
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use kebab-case: letras minúsculas, dígitos e hífens.');

/** O nome de um script de eval, direto na pasta `evals/` do agente (letras, dígitos, `.`, `-` e `_`). */
export const scriptFileSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
    'Use um nome de arquivo: letras, dígitos, ".", "-" e "_".',
  );

/** Quantas rodadas de trabalho um agente tem quando o arquivo não diz: a primeira e mais duas. */
export const DEFAULT_ATTEMPTS = 3;

/**
 * Uma verificação determinística do trabalho do agente, que roda quando ele termina um turno e só
 * passa com código 0: um script da pasta `evals/` dele (`evals/<arquivo>`, rodado na pasta em que o
 * agente trabalha, pelo shebang ou pelo `sh`) ou uma bateria dos testes do projeto (`suite`, pelo
 * id, na fila de testes, com o código da pasta como está). `timeout`, em minutos, vale para o script
 * (10, sem ele); a bateria tem o dela.
 */
const agentEvalSchema = z
  .strictObject({
    name: z.string().trim().min(1),
    script: z
      .string()
      .regex(/^evals\/[A-Za-z0-9][A-Za-z0-9._-]*$/, 'Use evals/<arquivo>.')
      .optional(),
    suite: slugSchema.optional(),
    timeout: z.number().int().min(1).max(180).optional(),
  })
  .refine(
    (check) => (check.script === undefined) !== (check.suite === undefined),
    'Cada eval tem um script ou uma suite (só um dos dois).',
  );

/** O frontmatter de `~/.verbo-ade/agents/<slug>.md`: o corpo do arquivo é o prompt de sistema. */
const agentFrontmatterSchema = z.strictObject({
  name: z.string().min(1),
  description: z.string().default(''),
  /** O codinome, um nome de estrela do catálogo (o `name` é o que o usuário escolheu). */
  codename: codenameSchema.optional(),
  /** O ícone e a cor que representam o agente. */
  avatar: avatarSchema.optional(),
  runtime: runtimeSchema,
  /**
   * Os servidores MCP da conta que o agente pode usar e, em cada um, quais ferramentas (sem a
   * lista, nenhum: o chat da conta usa todos, o agente só o que recebeu).
   */
  mcp: z.array(mcpAccessSchema).optional(),
  /**
   * As verificações que dizem que o trabalho do agente terminou, na ordem: quando ele termina o turno
   * de uma tarefa, todas rodam; se alguma falha, ele recebe a saída para corrigir.
   */
  evals: z
    .array(agentEvalSchema)
    .refine(
      (checks) => new Set(checks.map((check) => check.name)).size === checks.length,
      'Cada eval com um nome diferente.',
    )
    .optional(),
  /** Quantas rodadas de trabalho ele tem para os evals passarem (1 a 10; `DEFAULT_ATTEMPTS` sem ele). */
  attempts: z.number().int().min(1).max(10).optional(),
  /**
   * O agente pode pedir à pessoa a aprovação de itens (`request_approval`) também quando roda como
   * tarefa delegada num projeto. Ausente ou `false`, ele não pode.
   */
  requestApproval: z.boolean().optional(),
});

/**
 * O frontmatter como fica no `agent.md`: com a versão do arquivo. Um agente de antes dela (versão 0,
 * ou escrito à mão sem ela) não muda nada além de ganhar o campo; um da versão 1 tinha o corpo do
 * mascote (`avatar.shape`), que vira um ícone (`avatar.icon`).
 */
const agentFileSchema = agentFrontmatterSchema.extend({ version: z.literal(2) });

/** Um agente: o arquivo inteiro, com o nome dele (`slug`) e o prompt de sistema. */
export const agentSchema = agentFrontmatterSchema.extend({
  slug: slugSchema,
  systemPrompt: z.string(),
});

/**
 * A revisão do arquivo de cada agente (ou sala) quando a lista foi lida: salvar com ela recusa
 * gravar por cima de uma mudança feita depois por outro (outra janela, outro processo, o git).
 */
export const revisionSchema = z.string().min(1);
export const revisionsSchema = z.record(slugSchema, revisionSchema);

export type Agent = z.infer<typeof agentSchema>;
export { runtimeSchema, type Runtime } from './harness.schema';
export type AgentEval = z.infer<typeof agentEvalSchema>;

/** O `agent.md`, com a migração dos de antes da versão e a do mascote para o ícone. */
export const agentFileStored = storedFile(agentFileSchema, 2, {
  0: (data) => ({ ...data }),
  1: (data) =>
    data['avatar'] === undefined
      ? { ...data }
      : { ...data, avatar: avatarFromShape(data['avatar']) },
});
