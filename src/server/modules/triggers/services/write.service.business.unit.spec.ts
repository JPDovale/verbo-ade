import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { FilesRepository } from '../repositories/files.repository';
import { StateRepository } from '../repositories/state.repository';
import { WriteService } from './write.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-triggers-write-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NOW = '2026-12-01T08:30:00.000Z';

const CLAUDE = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'acceptEdits' as const,
  allowedTools: [],
  disallowedTools: [],
};

/** Os agentes `vega` (no projeto) e `sirius` (só na pasta de configuração). */
const VEGA = { slug: 'vega', name: 'Vega', description: '', runtime: CLAUDE, systemPrompt: '' };
const SIRIUS = { ...VEGA, slug: 'sirius', name: 'Sirius' };

const DAILY = { name: 'Revisão diária', agent: 'vega', cron: '0 9 * * *', timezone: 'UTC' };

/** Um projeto com o agente vega, a pasta privada e o relógio. */
function world() {
  const repo = folder();
  const disk = new FsAdapter('/');
  const definitions = new DefinitionsRepository(new FsAdapter(folder()), disk);
  definitions.write(VEGA, repo);
  definitions.write(SIRIUS);
  const files = new FilesRepository(disk);
  const state = new StateRepository(new FsAdapter(folder()));
  const write = new WriteService(files, definitions, state, new FixedMock(NOW));
  return { repo, files, state, write };
}

describe('WriteService', () => {
  test('[TGWRTS-BUS-U01] a new trigger takes its slug from the name, and its slots do not start counting yet', () => {
    const w = world();
    expect(w.write.execute({ project: w.repo, ...DAILY })).toStrictEqual({
      ok: true,
      value: 'revisao-diaria',
    });
    expect(readFileSync(join(w.repo, '.verbo/triggers/revisao-diaria.yaml'), 'utf8')).toBe(
      'name: Revisão diária\nagent: vega\ncron: 0 9 * * *\ntimezone: UTC\n',
    );
    expect(w.state.read(w.repo, 'revisao-diaria')).toStrictEqual({ ok: true, value: null });
  });

  test('[TGWRTS-BUS-U02] a name already taken gets a number at the end, and a name with no letter becomes gatilho', () => {
    const w = world();
    w.write.execute({ project: w.repo, ...DAILY });
    expect(w.write.execute({ project: w.repo, ...DAILY })).toStrictEqual({
      ok: true,
      value: 'revisao-diaria-2',
    });
    expect(w.write.execute({ project: w.repo, ...DAILY })).toStrictEqual({
      ok: true,
      value: 'revisao-diaria-3',
    });
    expect(w.write.execute({ project: w.repo, ...DAILY, name: '!!!' })).toStrictEqual({
      ok: true,
      value: 'gatilho',
    });
  });

  test('[TGWRTS-BUS-U03] the agent must be one of the project', () => {
    const w = world();
    expect(w.write.execute({ project: w.repo, ...DAILY, agent: 'sirius' })).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `O agente sirius não está neste projeto: ${w.repo.slice(1)}/.verbo/agents/sirius/agent.md não existe.`,
      },
    });
    expect(existsSync(join(w.repo, '.verbo/triggers'))).toBe(false);
  });

  test('[TGWRTS-BUS-U04] editing rewrites the file and counts the slots again from now', () => {
    const w = world();
    w.write.execute({ project: w.repo, ...DAILY });
    const edited = { ...DAILY, cron: '0 15 * * *' };
    expect(w.write.execute({ project: w.repo, slug: 'revisao-diaria', ...edited })).toStrictEqual({
      ok: true,
      value: 'revisao-diaria',
    });
    expect(w.files.read(w.repo, 'revisao-diaria')).toStrictEqual({ ok: true, value: edited });
    expect(w.state.read(w.repo, 'revisao-diaria')).toStrictEqual({
      ok: true,
      value: { armed: false, handled: NOW, runs: [] },
    });
  });

  test('[TGWRTS-BUS-U05] editing a slug that does not exist writes nothing, but a file that does not read is repaired', () => {
    const w = world();
    expect(w.write.execute({ project: w.repo, slug: 'nada', ...DAILY })).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: `${w.repo.slice(1)}/.verbo/triggers/nada.yaml não existe.`,
      },
    });
    expect(existsSync(join(w.repo, '.verbo/triggers'))).toBe(false);
    mkdirSync(join(w.repo, '.verbo/triggers'), { recursive: true });
    writeFileSync(join(w.repo, '.verbo/triggers/quebrado.yaml'), 'name: [');
    expect(w.write.execute({ project: w.repo, slug: 'quebrado', ...DAILY })).toStrictEqual({
      ok: true,
      value: 'quebrado',
    });
    expect(w.files.read(w.repo, 'quebrado')).toStrictEqual({ ok: true, value: DAILY });
  });

  test('[TGWRTS-BUS-U06] editing keeps the flag of this machine and restarts only the count', () => {
    const w = world();
    w.write.execute({ project: w.repo, ...DAILY });
    w.state.arm(w.repo, 'revisao-diaria', true, '2026-11-20T09:00:00.000Z');
    w.write.execute({ project: w.repo, slug: 'revisao-diaria', ...DAILY, cron: '0 15 * * *' });
    expect(w.state.read(w.repo, 'revisao-diaria')).toStrictEqual({
      ok: true,
      value: { armed: true, handled: NOW, runs: [] },
    });
  });
});
