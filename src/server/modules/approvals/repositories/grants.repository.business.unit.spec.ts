import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Approval } from '../../../../shared/schemas/approval.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { GrantsRepository } from './grants.repository';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-approvals-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const SPEC = 'apps/api/src/old.spec.ts [testes-preservacao] spec apagado';
const LOCK =
  'pnpm-lock.yaml [dependencias-versao-exata] lockfile mudou sem mudança de dependência declarada';

/** Uma aprovação de Ana, no chat dado, dos itens dados. */
function approvalOf(chat: string, items: string[]): Approval {
  return { by: 'ana-souza', at: '2026-12-03T10:00:00.000Z', chat, items };
}

describe('GrantsRepository', () => {
  test('[APREPO-BUS-U01] a branch nobody approved anything on has no approvals and no file to read', () => {
    const dir = folder();
    const approvals = new GrantsRepository(new FsAdapter(dir));
    expect(approvals.list(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: [] });
    expect(approvals.publish(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: null });
    expect(existsSync(join(dir, 'approvals.json'))).toBe(false);
  });

  test('[APREPO-BUS-U02] approvals are kept per branch of a project, oldest first, in the private folder', () => {
    const dir = folder();
    const approvals = new GrantsRepository(new FsAdapter(dir));
    const first = approvalOf('polaris-1', [SPEC]);
    const second = {
      ...approvalOf('polaris-2', [LOCK]),
      reason: 'o lockfile acompanha o pnpm novo',
    };
    approvals.add(LOJA, 'feat/banco', first);
    expect(approvals.add(LOJA, 'feat/banco', second)).toStrictEqual({
      ok: true,
      value: [first, second],
    });
    expect(approvals.list(LOJA, 'feat/conquistas')).toStrictEqual({ ok: true, value: [] });
    expect(approvals.list('/projetos/outra', 'feat/banco')).toStrictEqual({ ok: true, value: [] });
    expect(JSON.parse(readFileSync(join(dir, 'approvals.json'), 'utf8'))).toStrictEqual({
      version: 1,
      branches: { 'feat/banco@/projetos/loja': [first, second] },
    });
  });

  test('[APREPO-BUS-U03] the copy the evals read has the branch, every approved item once and each approval', () => {
    const dir = folder();
    const approvals = new GrantsRepository(new FsAdapter(dir));
    const first = approvalOf('polaris-1', [SPEC]);
    const second = approvalOf('polaris-2', [SPEC, LOCK]);
    approvals.add(LOJA, 'feat/banco', first);
    approvals.add(LOJA, 'feat/banco', second);
    const path = join(dir, 'approvals', 'projetos-loja-feat-banco.json');
    expect(approvals.publish(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: path });
    expect(JSON.parse(readFileSync(path, 'utf8'))).toStrictEqual({
      version: 1,
      project: LOJA,
      branch: 'feat/banco',
      items: [SPEC, LOCK],
      approvals: [first, second],
    });
  });

  test('[APREPO-BUS-U04] editing the copy approves nothing: it is made again from the private file', () => {
    const dir = folder();
    const approvals = new GrantsRepository(new FsAdapter(dir));
    const approval = approvalOf('polaris-1', [SPEC]);
    approvals.add(LOJA, 'feat/banco', approval);
    const path = join(dir, 'approvals', 'projetos-loja-feat-banco.json');
    expect(approvals.publish(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: path });
    writeFileSync(path, JSON.stringify({ items: [SPEC, LOCK] }));
    approvals.publish(LOJA, 'feat/banco');
    expect(JSON.parse(readFileSync(path, 'utf8'))).toStrictEqual({
      version: 1,
      project: LOJA,
      branch: 'feat/banco',
      items: [SPEC],
      approvals: [approval],
    });
    expect(approvals.list(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: [approval] });
  });

  test('[APREPO-BUS-U05] a broken approvals file is an error, not an empty list', () => {
    const dir = folder();
    writeFileSync(
      join(dir, 'approvals.json'),
      JSON.stringify({ version: 1, branches: { x: [{}] } }),
    );
    const approvals = new GrantsRepository(new FsAdapter(dir));
    expect(approvals.list(LOJA, 'feat/banco')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-approvals',
        message:
          'approvals.json: branches.x.0.by: Invalid input: expected string, received undefined; branches.x.0.at: Invalid input: expected string, received undefined; branches.x.0.chat: Invalid input: expected string, received undefined; branches.x.0.items: Invalid input: expected array, received undefined',
      },
    });
    expect(approvals.add(LOJA, 'feat/banco', approvalOf('polaris-1', [SPEC])).ok).toBe(false);
    expect(approvals.publish(LOJA, 'feat/banco').ok).toBe(false);
  });
});
