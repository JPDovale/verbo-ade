import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/home/mocks/fixed.mock';
import { PeopleRepository } from './people.repository';

const roots: string[] = [];

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-people-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const disk = new FsAdapter('/');

const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-5.5',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
};

describe('PeopleRepository', () => {
  test('[PJPPLR-BUS-U01] a person without a file has no runtime of their own', () => {
    expect(new PeopleRepository(disk).read(project(), 'ana-souza')).toStrictEqual({
      ok: true,
      value: {},
    });
  });

  test('[PJPPLR-BUS-U02] choosing writes only the file of the person, and it is read back', () => {
    const dir = project();
    const people = new PeopleRepository(disk);
    expect(people.choose(dir, 'ana-souza', 'vega', CODEX)).toStrictEqual({
      ok: true,
      value: { vega: CODEX },
    });
    expect(readFileSync(join(dir, '.verbo/people/ana-souza.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes:\n  vega:\n    provider: codex\n    model: gpt-5.5\n    reasoningEffort: high\n    approvalPolicy: on-request\n    sandbox: workspace-write\n',
    );
    expect(people.read(dir, 'ana-souza')).toStrictEqual({ ok: true, value: { vega: CODEX } });
    expect(existsSync(join(dir, '.verbo/agents'))).toBe(false);
  });

  test('[PJPPLR-BUS-U03] choosing null goes back to the default, keeping the other agents', () => {
    const dir = project();
    const people = new PeopleRepository(disk);
    people.choose(dir, 'ana-souza', 'vega', CODEX);
    people.choose(dir, 'ana-souza', 'sirius', CODEX);
    expect(people.choose(dir, 'ana-souza', 'vega', null)).toStrictEqual({
      ok: true,
      value: { sirius: CODEX },
    });
  });

  test('[PJPPLR-BUS-U04] a person that is not kebab-case is refused without touching the disk', () => {
    const dir = project();
    expect(new PeopleRepository(disk).choose(dir, '../agents', 'vega', CODEX)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-person',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(existsSync(join(dir, '.verbo'))).toBe(false);
  });

  test('[PJPPLR-BUS-U05] a file out of the format is an error that points the file', () => {
    const dir = project();
    mkdirSync(join(dir, '.verbo/people'), { recursive: true });
    writeFileSync(join(dir, '.verbo/people/ana-souza.yaml'), 'version: 1\nrunt: {}\n');
    expect(new PeopleRepository(disk).read(dir, 'ana-souza')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-person',
        message:
          '.verbo/people/ana-souza.yaml: runtimes: Invalid input: expected record, received undefined',
      },
    });
  });

  test('[PJPPLR-BUS-U06] picking an account keeps the runtimes, and the accounts are read back', () => {
    const dir = project();
    const people = new PeopleRepository(disk);
    people.choose(dir, 'ana-souza', 'vega', CODEX);
    expect(people.pick(dir, 'ana-souza', 'vega', 'codex-obra')).toStrictEqual({
      ok: true,
      value: { vega: 'codex-obra' },
    });
    expect(people.accounts(dir, 'ana-souza')).toStrictEqual({
      ok: true,
      value: { vega: 'codex-obra' },
    });
    expect(people.read(dir, 'ana-souza')).toStrictEqual({ ok: true, value: { vega: CODEX } });
    expect(people.choose(dir, 'ana-souza', 'vega', null)).toStrictEqual({ ok: true, value: {} });
    expect(people.accounts(dir, 'ana-souza')).toStrictEqual({
      ok: true,
      value: { vega: 'codex-obra' },
    });
  });

  test('[PJPPLR-BUS-U07] undoing the last account choice takes the accounts out of the file', () => {
    const dir = project();
    const people = new PeopleRepository(disk);
    people.pick(dir, 'ana-souza', 'vega', 'codex-obra');
    expect(people.pick(dir, 'ana-souza', 'vega', null)).toStrictEqual({ ok: true, value: {} });
    expect(readFileSync(join(dir, '.verbo/people/ana-souza.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes: {}\n',
    );
  });

  test('[PJPPLR-BUS-U08] a person without a file has no trigger armed', () => {
    expect(new PeopleRepository(disk).armed(project(), 'ana-souza')).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[PJPPLR-BUS-U09] arming keeps the triggers sorted and once each, with the runtimes and accounts', () => {
    const dir = project();
    const people = new PeopleRepository(disk);
    people.choose(dir, 'ana-souza', 'vega', CODEX);
    people.pick(dir, 'ana-souza', 'vega', 'codex-obra');
    people.arm(dir, 'ana-souza', 'varredura', true);
    expect(people.arm(dir, 'ana-souza', 'revisao', true)).toStrictEqual({
      ok: true,
      value: ['revisao', 'varredura'],
    });
    expect(people.arm(dir, 'ana-souza', 'revisao', true)).toStrictEqual({
      ok: true,
      value: ['revisao', 'varredura'],
    });
    expect(people.armed(dir, 'ana-souza')).toStrictEqual({
      ok: true,
      value: ['revisao', 'varredura'],
    });
    expect(people.read(dir, 'ana-souza')).toStrictEqual({ ok: true, value: { vega: CODEX } });
    expect(people.accounts(dir, 'ana-souza')).toStrictEqual({
      ok: true,
      value: { vega: 'codex-obra' },
    });
  });

  test('[PJPPLR-BUS-U10] disarming the last trigger takes the triggers out of the file', () => {
    const dir = project();
    const people = new PeopleRepository(disk);
    people.arm(dir, 'ana-souza', 'revisao', true);
    expect(readFileSync(join(dir, '.verbo/people/ana-souza.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes: {}\ntriggers:\n  - revisao\n',
    );
    expect(people.arm(dir, 'ana-souza', 'revisao', false)).toStrictEqual({ ok: true, value: [] });
    expect(readFileSync(join(dir, '.verbo/people/ana-souza.yaml'), 'utf8')).toBe(
      'version: 1\nruntimes: {}\n',
    );
  });

  test('[PJPPLR-BUS-U11] choosing a runtime keeps the triggers armed', () => {
    const dir = project();
    const people = new PeopleRepository(disk);
    people.arm(dir, 'ana-souza', 'revisao', true);
    people.choose(dir, 'ana-souza', 'vega', CODEX);
    people.pick(dir, 'ana-souza', 'vega', null);
    expect(people.armed(dir, 'ana-souza')).toStrictEqual({ ok: true, value: ['revisao'] });
  });

  test('[PJPPLR-BUS-U12] the file of a person in a folder of a context lives in the .verbo of its primary', () => {
    const primary = project();
    const member = project();
    const people = new PeopleRepository(disk, new FixedMock({ [member]: primary }));
    expect(people.choose(member, 'ana-souza', 'vega', CODEX).ok).toBe(true);
    expect(existsSync(join(primary, '.verbo/people/ana-souza.yaml'))).toBe(true);
    expect(existsSync(join(member, '.verbo'))).toBe(false);
    expect(people.read(member, 'ana-souza')).toStrictEqual({ ok: true, value: { vega: CODEX } });
  });
});
