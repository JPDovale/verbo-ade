import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';
import { slugSchema } from '../schemas/agent.schema';
import { chatAttentionSchema } from '../schemas/chat.schema';
import { projectPathSchema, projectSchema } from '../schemas/project.schema';
import {
  fingerprintSchema,
  machineViewSchema,
  remoteAddressSchema,
  remoteNameSchema,
  remoteProbeSchema,
  remoteSchema,
} from '../schemas/remote.schema';
import { findingSchema } from '../schemas/settings.schema';

/** Uma máquina pelo id: `local`, a desta interface, ou o id de uma remota. */
const byMachine = z.strictObject({ machine: z.string().min(1).max(80) });

/** Um contexto marcado: a chave (a Pessoal, `''`; um projeto, a raiz) e o que espera a pessoa nele. */
const contextMarkSchema = z.strictObject({
  key: z.union([z.literal(''), projectPathSchema]),
  status: chatAttentionSchema,
});

/** Uma máquina com contextos marcados: o estado mais urgente entre eles e cada um. */
const machineMarksSchema = z.strictObject({
  machine: byMachine.shape.machine,
  status: chatAttentionSchema,
  contexts: z.array(contextMarkSchema),
});

/**
 * As máquinas ligadas a esta interface: a local e as remotas, cada uma com o servidor do Verbo
 * rodando nela (nas remotas, sem interface). A lista mora no servidor desta máquina (`list`, `add`,
 * `remove`); a conexão com cada uma é do processo principal (o resto), por um túnel de `ssh`. As
 * marcas das abas de todas as máquinas (`marks`) também são do processo principal, que as acompanha
 * pelos eventos de cada uma.
 *
 * A interface conversa com uma máquina por vez, a do contexto escolhido (`focus`): as operações dos
 * outros contratos vão para ela. As de transcrição, as de aparência e a lista de máquinas vão sempre
 * ao servidor local.
 */
export const remotesContract = defineContract('remotes', {
  /** As máquinas remotas guardadas (no servidor desta máquina). */
  list: { input: z.strictObject({}), output: z.strictObject({ remotes: z.array(remoteSchema) }) },
  /** Guarda uma máquina remota; o id sai do nome, sem repetir nem ser `local`. */
  add: {
    input: z.strictObject({ name: remoteNameSchema, ...remoteAddressSchema.shape }),
    output: remoteSchema,
  },
  /** Tira uma máquina remota da lista (o servidor de lá segue rodando). */
  remove: { input: z.strictObject({ id: slugSchema }), output: z.strictObject({ id: slugSchema }) },
  /** Todas as máquinas, a local primeiro, com a conexão e o uso de cada uma agora. */
  overview: {
    input: z.strictObject({}),
    output: z.strictObject({ machines: z.array(machineViewSchema) }),
  },
  /** Testa um endereço pelo `ssh`, sem guardar nada: o servidor de lá respondeu, ou o que falta. */
  probe: { input: remoteAddressSchema, output: remoteProbeSchema },
  /**
   * Passa a confiar nas chaves que a pessoa conferiu (pelas impressões digitais): só elas são
   * guardadas; se a máquina apresentar outra na hora, nada é guardado.
   */
  trust: {
    input: z.strictObject({
      ...remoteAddressSchema.shape,
      fingerprints: z.array(fingerprintSchema).min(1).max(8),
    }),
    output: z.strictObject({ trusted: z.boolean() }),
  },
  /** A máquina que recebe as chamadas da interface daqui em diante (a do contexto escolhido). */
  focus: { input: byMachine, output: byMachine },
  /** Tenta de novo a conexão com uma máquina remota, agora. */
  reconnect: { input: byMachine, output: byMachine },
  /**
   * Pede de novo, agora, que o servidor sem interface de uma remota fique na versão desta interface
   * (o pedido automático é um por remota a cada sessão do app; este, sempre).
   */
  align: { input: byMachine, output: byMachine },
  /** Os projetos abertos numa máquina (os contextos dela na faixa), sem trocar a máquina em foco. */
  projects: {
    input: byMachine,
    output: z.strictObject({ projects: z.array(projectSchema), invalid: z.array(findingSchema) }),
  },
  /**
   * O que espera a pessoa em cada máquina conectada (a em foco também): por máquina, o estado mais
   * urgente e o de cada contexto marcado (uma aprovação, uma pergunta, um chat terminado sem ser
   * visto). Só vêm as máquinas com algum contexto marcado; a resposta é o que já se sabe, sem esperar.
   */
  marks: {
    input: z.strictObject({}),
    output: z.strictObject({ machines: z.array(machineMarksSchema) }),
  },
});

/**
 * O que muda nas máquinas: `changed`, a lista (avisa o servidor local) ou a conexão de alguma delas
 * (avisa o processo principal); quem mostra relê o `overview`. `marked`, as marcas de alguma máquina
 * mudaram (avisa o processo principal); quem mostra relê o `marks`.
 */
export const remotesEvents = defineEvents('remotes', {
  changed: z.strictObject({}),
  marked: z.strictObject({}),
});
