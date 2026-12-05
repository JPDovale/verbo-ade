import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import { RunsRepository } from '../repositories/runs.repository';
import { BeginService } from './begin.service';
import { StartService } from './start.service';
import { IterateService } from './iterate.service';
import { IteratingService } from './iterating.service';
import { AttributeService } from './attribute.service';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';

/** O começo, a iteração e o vínculo das execuções das métricas, sobre o mesmo registro e relógio. */
function tracking(runs: RunsRepository, clock: ClockProvider) {
  const begin = new BeginService(runs, clock);
  return {
    start: new StartService(begin, runs, clock),
    iterate: new IterateService(begin, runs, clock),
    iterating: new IteratingService(runs),
    attribute: new AttributeService(runs),
  };
}

const AT = '2026-11-28T00:00:00.000Z';
const roots: string[] = [];

function folder(): string {
  const path = mkdtempSync(join(tmpdir(), 'verbo-metrics-'));
  roots.push(path);
  return path;
}

afterEach(() => roots.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));

function chatFor(project: string, id: string, slug: string): Chat {
  return {
    id,
    project,
    title: 'private task',
    createdAt: AT,
    parent: 'private-chat',
    subject: { kind: 'agent', slug },
    runtime: {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    },
  };
}

/** A conversa da pessoa com o modelo (sem agente, sem quem delegou), no projeto. */
function personFor(project: string): Chat {
  return {
    id: 'person',
    project,
    title: 'iterating',
    createdAt: AT,
    runtime: chatFor(project, 'person', 'human').runtime,
  };
}

const COPY = { path: '/copias/filtro', branch: 'verbo/filtro', from: 'main' };

describe('IteratingService', () => {
  test('[ITER0-BUS-U01] a chat of the person iterates only in a worktree, its own or one it created, not by an old task', () => {
    const project = folder();
    const privateFiles = new FsAdapter(folder());
    const disk = new FsAdapter('/');
    new ManifestsRepository(disk).write(project, { name: 'Loja', version: 1 });
    privateFiles.publish('metrics/flows/person.json', JSON.stringify('f'.repeat(32)));
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32)]);
    const runs = new RunsRepository(privateFiles, disk, runsClock);
    const track = tracking(runs, runsClock);
    const person = personFor(project);
    expect(track.iterating.execute(person)).toBe(false);
    expect(
      track.iterating.execute({ ...chatFor(project, 'lead', 'polaris'), worktree: COPY }),
    ).toBe(false);
    track.iterate.execute(person);
    expect(track.iterating.execute(person)).toBe(true);
    expect(runs.taskOf('person')).toBe('a'.repeat(32));
  });

  test('[ITER0-BUS-U02] a subagent working in a worktree is no iteration of its own', () => {
    const project = folder();
    const runsClock = new ScriptedMock(AT, ['a'.repeat(32)]);
    const runs = new RunsRepository(new FsAdapter(folder()), new FsAdapter('/'), runsClock);
    const track = tracking(runs, runsClock);
    const helper = {
      ...personFor(project),
      id: 'ajudante',
      worktree: COPY,
      subagent: { caller: 'person', label: 'testes' },
    };
    expect(track.iterating.execute(helper)).toBe(false);
    expect(track.iterating.execute({ ...helper, subagent: undefined })).toBe(true);
  });
});
