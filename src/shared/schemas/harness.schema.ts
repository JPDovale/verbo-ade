import { z } from 'zod';
import { AUTONOMIES, EFFORTS } from '../kernel/harness';

/**
 * O id de um harness de agentes: aberto aqui (um texto em kebab-case), validado contra o registro de
 * adapters que a montagem monta. É o que os arquivos guardam (o `provider` de um runtime, de uma conta).
 */
export const harnessIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use o id de um harness, em kebab-case.');

/** Um valor de uma escolha do runtime: uma das opções, ligado ou desligado, ou uma lista de ferramentas. */
const runtimeValueSchema = z.union([z.string(), z.boolean(), z.array(z.string().min(1))]);

/**
 * Como algo roda num harness (um agente, um chat): o harness, o modelo e as escolhas dele (o esforço,
 * as permissões), cada uma na chave que o descritor do harness diz. O formato de cada harness é o do
 * adapter dele, que valida o resto quando roda.
 */
export const runtimeSchema = z
  .object({ provider: harnessIdSchema, model: z.string().min(1) })
  .catchall(runtimeValueSchema);

/** O esforço na escala comum aos harnesses: o de um subagente, que cada harness traduz para o dele. */
export const effortSchema = z.enum(EFFORTS);

/**
 * Quão livre um runtime roda, na escala comum aos harnesses, do mais preso ao mais livre: só planeja,
 * pergunta antes de agir, aceita edições, age sem perguntar, ou sem limite nenhum. É a tradução das
 * permissões de um harness para outro (a de um subagente noutro harness).
 */
export const autonomySchema = z.enum(AUTONOMIES);

const keySchema = z.string().min(1);

/**
 * Uma escolha do runtime de um harness: a chave dela no runtime, as opções, a de quem não escolhe e se
 * a caixa de mensagem de um chat a mostra (além da criação de um agente). Uma escolha `switch` é
 * ligada ou desligada (`on`/`off`), e o runtime a guarda como booleano.
 */
const settingSchema = z.strictObject({
  key: keySchema,
  kind: z.enum(['choice', 'switch']),
  options: z.array(keySchema).min(1),
  default: keySchema,
  composer: z.boolean(),
});

/**
 * Um nível de autonomia num harness: as escolhas que o runtime traduzido recebe (a primeira entrada de
 * cada nível) e as que reconhecem o nível num runtime (`match`, cada chave com os valores aceitos; sem
 * ele, as próprias escolhas). O nível de um runtime é o da primeira entrada que casa.
 */
const autonomyLevelSchema = z.strictObject({
  level: autonomySchema,
  settings: z.record(keySchema, keySchema),
  match: z.record(keySchema, z.array(keySchema)).optional(),
});

/**
 * O que um adapter de harness declara de si: o id que os arquivos guardam, o nome, os modelos (e o de
 * quem não escolhe), o esforço e as escolhas de permissão com as chaves do runtime, as ferramentas que
 * um agente pode liberar ou bloquear uma a uma, os nomes da ferramenta de shell nos eventos, se ele
 * roda os agentes de uma sala como subagentes próprios e como as permissões dele se traduzem.
 */
export const harnessDescriptorSchema = z.strictObject({
  id: harnessIdSchema,
  label: z.string().min(1),
  models: z.array(z.strictObject({ id: keySchema, name: z.string().min(1) })).min(1),
  defaultModel: keySchema,
  effort: z.strictObject({
    key: keySchema,
    options: z.array(keySchema).min(1),
    default: keySchema,
  }),
  settings: z.array(settingSchema),
  rules: z
    .strictObject({ allow: keySchema, deny: keySchema, tools: z.array(keySchema) })
    .optional(),
  shell: z.array(keySchema),
  crew: z.boolean(),
  autonomy: z.array(autonomyLevelSchema).min(1),
});

export type {
  Autonomy,
  Effort,
  HarnessDescriptor,
  HarnessSetting,
  Runtime,
} from '../kernel/harness';
export {
  autonomyOf,
  composerMisfit,
  effortOf,
  harnessEffortOf,
  misfit,
  registeredEffortOf,
  retune,
  settingOf,
  stored,
  translate,
  unfit,
} from '../kernel/harness';
