import { z } from 'zod';
import { runtimeSchema, slugSchema } from '../schemas/agent.schema';
import {
  branchSchema,
  contextFolderSchema,
  projectPathSchema,
  projectSchema,
} from '../schemas/project.schema';
import { browsedSchema } from '../schemas/remote.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

const byPath = z.strictObject({ path: projectPathSchema });
const runtimes = z.record(slugSchema, runtimeSchema);
const accounts = z.record(slugSchema, slugSchema);
const folders = z.strictObject({ folders: z.array(contextFolderSchema) });

/**
 * Os projetos: repositórios git com a pasta `.verbo` (os agentes e as salas do projeto, versionados
 * com ele), abertos nesta máquina. Os agentes e as salas de um projeto passam pelos módulos `agents`
 * e `rooms`, com o `project`; aqui fica como cada agente roda para a pessoa.
 */
export const projectsContract = defineContract('projects', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ projects: z.array(projectSchema), invalid: z.array(findingSchema) }),
  },
  /** Abre o repositório git que contém a pasta (sem `.verbo`, ela nasce com o `verbo.yaml`). */
  add: { input: byPath, output: projectSchema },
  /** Fecha o projeto nesta máquina: os arquivos dele ficam. */
  remove: { input: byPath, output: byPath },
  /**
   * As pastas de dentro de uma pasta da máquina do servidor (sem `path`, a pasta pessoal do usuário
   * de lá): é como a interface escolhe a pasta de um projeto numa máquina remota, onde o diálogo de
   * pasta do sistema não enxerga.
   */
  browse: {
    input: z.strictObject({ path: projectPathSchema.nullable() }),
    output: browsedSchema,
  },
  /**
   * Quem é a pessoa no projeto, como cada agente roda para ela (os que ela trocou) e qual conta cada
   * um usa (os em que ela escolheu uma).
   */
  mine: {
    input: byPath,
    output: z.strictObject({ person: slugSchema.nullable(), runtimes, accounts }),
  },
  /** Como um agente do projeto roda para a pessoa, ou de volta ao padrão dele (`null`). */
  choose: {
    input: z.strictObject({
      path: projectPathSchema,
      agent: slugSchema,
      runtime: runtimeSchema.nullable(),
    }),
    output: z.strictObject({ runtimes }),
  },
  /**
   * A conta (desta máquina, do provedor com que o agente roda para a pessoa) que um agente do
   * projeto usa, ou nenhuma escolhida (`null`): com mais de uma conta do provedor, o agente fica
   * pendente até a pessoa escolher.
   */
  pick: {
    input: z.strictObject({
      path: projectPathSchema,
      agent: slugSchema,
      connection: slugSchema.nullable(),
    }),
    output: z.strictObject({ accounts }),
  },
  /**
   * As branches do repositório (as locais e as `origin/…`), a em que ele está e a base do projeto
   * (a do `verbo.yaml`; `null` enquanto ninguém a escolheu).
   */
  branches: {
    input: byPath,
    output: z.strictObject({
      branches: z.array(branchSchema),
      current: branchSchema.nullable(),
      base: branchSchema.nullable(),
    }),
  },
  /** Escolhe a branch base do projeto (uma que existe), gravada no `verbo.yaml`; `null` a tira. */
  base: {
    input: z.strictObject({ path: projectPathSchema, branch: branchSchema.nullable() }),
    output: z.strictObject({ base: branchSchema.nullable() }),
  },
  /**
   * As outras pastas do contexto do projeto (as do `verbo.yaml` dele), com onde cada uma está nesta
   * máquina; um clone que ainda não foi indicado, mas está ao lado do projeto, é achado sozinho.
   */
  folders: {
    input: byPath,
    output: z.strictObject({
      folders: z.array(contextFolderSchema),
      primary: contextFolderSchema.nullable(),
    }),
  },
  /**
   * Junta ao contexto o repositório git que contém a pasta (pelo `origin` dele, gravado no
   * `verbo.yaml` do projeto) ou, se ele já está no contexto, diz que o clone dele nesta máquina é este.
   */
  attach: {
    input: z.strictObject({ path: projectPathSchema, folder: projectPathSchema }),
    output: folders,
  },
  /** Tira do contexto o repositório desse `origin` (os arquivos dele ficam onde estão). */
  detach: {
    input: z.strictObject({
      path: projectPathSchema,
      remote: z.string().min(1, 'Diga o origin do repositório a tirar do contexto.'),
    }),
    output: folders,
  },
  /**
   * Troca o repositório principal do contexto pela pasta dada (um clone de uma das pastas dele): a
   * estrutura muda de `.verbo`, os dois `verbo.yaml` são reescritos, e devolve o caminho do novo
   * principal, que passa a ser o projeto aberto aqui. As mudanças ficam para a pessoa commitar.
   */
  promote: {
    input: z.strictObject({ path: projectPathSchema, folder: projectPathSchema }),
    output: z.strictObject({ path: projectPathSchema }),
  },
});
