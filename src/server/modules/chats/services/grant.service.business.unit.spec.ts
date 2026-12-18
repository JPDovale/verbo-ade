import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { GrantsRepository } from '../../approvals/repositories/grants.repository';
import { GrantService } from './grant.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const AT = '2026-12-03T10:00:00.000Z';
const SPEC = 'apps/api/src/old.spec.ts [testes-preservacao] spec apagado';
const BROKEN = { code: 'clock-broken', message: 'O relógio parou.' };

/** As aprovações numa pasta privada nova. */
function grants() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-grant-'));
  roots.push(dir);
  return { dir, approvals: new GrantsRepository(new FsAdapter(dir)) };
}

describe('GrantService', () => {
  test('[GRANT-BUS-U01] records what the person approved with the time of now, and answers the approvals of the branch', () => {
    const { approvals } = grants();
    const grant = new GrantService(new FixedMock(AT), approvals);
    const approval = { by: 'ana-souza', at: AT, chat: 'dev-1', items: [SPEC] };
    expect(
      grant.execute(LOJA, 'feat/banco', { by: 'ana-souza', chat: 'dev-1', items: [SPEC] }),
    ).toStrictEqual({ ok: true, value: [approval] });
    expect(approvals.list(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: [approval] });
  });

  test('[GRANT-BUS-U02] without the time, nothing is recorded and the failure comes back', () => {
    const { approvals } = grants();
    const grant = new GrantService(new ScriptedMock(AT, [], { now: BROKEN }), approvals);
    expect(
      grant.execute(LOJA, 'feat/banco', { by: 'ana-souza', chat: 'dev-1', items: [SPEC] }),
    ).toStrictEqual({ ok: false, error: BROKEN });
    expect(approvals.list(LOJA, 'feat/banco')).toStrictEqual({ ok: true, value: [] });
  });

  test('[GRANT-BUS-U03] a record the approvals refuse comes back as they said it', () => {
    const { dir, approvals } = grants();
    writeFileSync(join(dir, 'approvals.json'), '{');
    const refused = approvals.list(LOJA, 'feat/banco');
    expect(refused.ok).toBe(false);
    expect(
      new GrantService(new FixedMock(AT), approvals).execute(LOJA, 'feat/banco', {
        by: 'ana-souza',
        chat: 'dev-1',
        items: [SPEC],
      }),
    ).toStrictEqual(refused);
  });
});
