import { z } from 'zod';
import { machineOccupancySchema } from '../schemas/machine.schema';
import { projectPathSchema } from '../schemas/project.schema';
import {
  sandboxAppSchema,
  sandboxContainerSchema,
  sandboxLimitSchema,
  sandboxSchema,
  sandboxUsageSchema,
} from '../schemas/sandbox.schema';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';

const byId = z.strictObject({ id: sandboxSchema.shape.id });
const logSchema = z.strictObject({
  text: z.string(),
  start: z.number().int().min(0),
  next: z.number().int().min(0),
});
const byProject = z.strictObject({ project: projectPathSchema });
const serviceSchema = z.string().trim().min(1);

/**
 * Os sandboxes: a aplicação de uma pasta (a raiz do projeto, a worktree de um agente) subindo como a
 * receita do projeto (`.verbo/sandbox.yaml`) manda, com portas e containers só dela. Vários rodam ao
 * mesmo tempo, sem um disputar a porta do outro; quem cria as pastas (as cópias de trabalho) são os
 * agentes, nas tarefas.
 */
export const sandboxesContract = defineContract('sandboxes', {
  /**
   * Os sandboxes desta máquina (de todos os projetos), com o estado de cada um agora, e o limite de
   * sandboxes no ar de cada projeto que tem um.
   */
  list: {
    input: z.strictObject({}),
    output: z.strictObject({
      sandboxes: z.array(sandboxSchema),
      limits: z.record(projectPathSchema, sandboxLimitSchema),
    }),
  },
  /**
   * Sobe a aplicação na pasta dada (onde se trabalha agora: a raiz do projeto ou a worktree de um
   * agente), no sandbox dela: o que ela já tem, ou um novo, na branch em que ela está. Nada de cópia
   * nem de branch nova.
   */
  create: {
    input: z.strictObject({ folder: projectPathSchema }),
    output: sandboxSchema,
  },
  /** Sobe a aplicação do sandbox (prepara a cópia na primeira vez). */
  start: { input: byId, output: sandboxSchema },
  /** Para a aplicação: a cópia e as portas continuam dele. */
  stop: { input: byId, output: sandboxSchema },
  /**
   * Para e apaga o sandbox: os containers saem e as portas voltam a ficar livres. A pasta de quem
   * chamou fica; só a cópia de uma tarefa (ou uma cópia antiga, na pasta dos sandboxes) sai.
   */
  remove: { input: byId, output: byId },
  /**
   * O que a aplicação escreveu (o fim, quando é muito); `colored`, com as cores do terminal. Com
   * `from` (até onde quem lê já tem), só o que veio depois: o texto vai de `start` a `next` (um
   * `start` diferente do `from` quer dizer que o começo já foi embora, e quem lê refaz a tela).
   */
  log: {
    input: byId.extend({
      colored: z.boolean().optional(),
      from: z.number().int().min(0).optional(),
    }),
    output: logSchema,
  },
  /**
   * A receita do projeto (o texto do `.verbo/sandbox.yaml`; `null` sem ele) e uma sugestão, mapeada
   * do que o repositório mostra (o `package.json`, os `.env` de exemplo).
   */
  recipe: {
    input: byProject,
    output: z.strictObject({ text: z.string().nullable(), suggested: z.string() }),
  },
  /**
   * O quanto cada sandbox do projeto gasta agora (a aplicação e os containers dele): CPU e memória,
   * lidas na hora e não gravadas. Ler não conta como uso do sandbox.
   */
  usage: {
    input: byProject,
    output: z.strictObject({ usage: z.array(sandboxUsageSchema) }),
  },
  /**
   * Quantos sandboxes do projeto rodam (`running`), estão a caminho (na fila, preparando, subindo ou
   * parando: `moving`) e ocupam uma vaga do limite (os sandboxes, sem as worktrees, no ar: `up`).
   */
  tally: {
    input: byProject,
    output: z.strictObject({
      running: z.number().int().min(0),
      moving: z.number().int().min(0),
      up: z.number().int().min(0),
    }),
  },
  /**
   * Quanto o limite de sandboxes da máquina está ocupado, somando todos os projetos: os que ocupam
   * uma vaga (os sandboxes, sem as worktrees, no ar) e os que esperam na fila.
   */
  occupancy: { input: z.strictObject({}), output: machineOccupancySchema },
  /**
   * O consumo somado dos sandboxes do projeto no ar (sem as worktrees), lido na hora: a CPU em
   * porcentagem da máquina, a memória e a total dela. `null`: nenhum no ar, ou nada lido.
   */
  spent: {
    input: byProject,
    output: z.strictObject({
      spent: z
        .strictObject({
          cpu: z.number().min(0).max(100),
          memory: z.number().int().min(0),
          total: z.number().int().min(0),
        })
        .nullable(),
    }),
  },
  /**
   * Grava quantos sandboxes do projeto podem estar no ar ao mesmo tempo nesta máquina (`null`: sem
   * limite). Os que passam do limite esperam na fila e sobem sozinhos quando uma vaga abre.
   */
  limit: {
    input: z.strictObject({ project: projectPathSchema, limit: sandboxLimitSchema.nullable() }),
    output: z.strictObject({ project: projectPathSchema, limit: sandboxLimitSchema.nullable() }),
  },
  /**
   * Os serviços dos composes da receita de um sandbox: os marcados para a próxima subida, os que
   * sobem por dependência e os que têm um container no ar agora. Sem composes, nenhum.
   */
  containers: {
    input: byId,
    output: z.strictObject({
      containers: z.array(sandboxContainerSchema),
      apps: z.array(sandboxAppSchema),
    }),
  },
  /**
   * Grava o que sobe na próxima subida do sandbox: os serviços dos composes e as portas com comando
   * próprio (cada um `null`: todos; sem ele, como estava). Não liga nem desliga nada agora.
   */
  select: {
    input: z.strictObject({
      id: sandboxSchema.shape.id,
      services: z.array(serviceSchema).nullable().optional(),
      apps: z.array(serviceSchema).nullable().optional(),
    }),
    output: z.strictObject({
      id: sandboxSchema.shape.id,
      services: z.array(z.string()).nullable(),
      apps: z.array(z.string()).nullable(),
    }),
  },
  /**
   * Para só os containers dos serviços dados do sandbox (a aplicação e os outros continuam); devolve
   * os que estavam no ar e pararam.
   */
  halt: {
    input: z.strictObject({ id: sandboxSchema.shape.id, services: z.array(serviceSchema).min(1) }),
    output: z.strictObject({ id: sandboxSchema.shape.id, halted: z.array(z.string()) }),
  },
  /** Grava a receita do projeto (só se ela for válida). */
  save: {
    input: z.strictObject({ project: projectPathSchema, text: z.string().min(1) }),
    output: z.strictObject({ text: z.string() }),
  },
});

/**
 * O que o servidor avisa dos sandboxes: `changed`, um sandbox mudou (criado, apagado, o estado, a
 * saúde das portas, os containers, o limite do projeto); `wrote`, a aplicação dele escreveu.
 */
export const sandboxesEvents = defineEvents('sandboxes', {
  /** `id` nulo: mudou o que vale para o projeto (o limite), não um sandbox. */
  changed: z.strictObject({ id: sandboxSchema.shape.id.nullable() }),
  wrote: byId,
});
