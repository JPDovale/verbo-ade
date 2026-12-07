import { describe, expect, test } from 'vitest';
import { familyOf } from './family';

/** Um chat da pessoa, sem agente. */
const free = { id: 'livre' };
/** Um agente e quem trabalha para ele: um delegado, o delegado do delegado e um subagente. */
const lead = { id: 'lider', subject: { kind: 'agent' } };
const task = { id: 'tarefa', subject: { kind: 'agent' }, parent: 'lider' };
const deeper = { id: 'mais-fundo', subject: { kind: 'agent' }, parent: 'tarefa' };
const helper = { id: 'ajudante', subagent: { caller: 'tarefa' } };
/** Um agente que o chat livre chamou: ele começa a própria família. */
const called = { id: 'chamado', subject: { kind: 'agent' }, parent: 'livre' };
/** Um subagente de quem já não existe. */
const orphan = { id: 'orfao', subagent: { caller: 'apagado' } };

describe('familyOf', () => {
  test('[FAMILY-BUS-U01] the roots are the chats no agent delegated, those a free chat called, and the orphans', () => {
    const family = familyOf([free, lead, task, deeper, helper, called, orphan]);
    expect(family.roots).toStrictEqual([free, lead, called, orphan]);
  });

  test('[FAMILY-BUS-U02] the members of a chat are everyone working for it, at any level, nearest first', () => {
    const family = familyOf([free, lead, task, deeper, helper, called, orphan]);
    expect(family.membersOf('lider')).toStrictEqual([task, deeper, helper]);
    expect(family.membersOf('tarefa')).toStrictEqual([deeper, helper]);
    expect(family.membersOf('livre')).toStrictEqual([]);
  });
});
