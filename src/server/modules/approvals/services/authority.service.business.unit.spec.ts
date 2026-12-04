import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock as FixedGit } from '../../../shared/providers/git/mocks/fixed.mock';
import { GrantsRepository } from '../repositories/grants.repository';
import { AuthorityService } from './authority.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LOJA = '/projetos/loja';
const SPEC = 'apps/api/src/old.spec.ts [testes-preservacao] spec apagado';
const LOCK =
  'pnpm-lock.yaml [dependencias-versao-exata] lockfile mudou sem mudança de dependência declarada';

/** O serviço com uma pasta privada nova. */
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-authority-'));
  roots.push(dir);
  const approvals = new GrantsRepository(new FsAdapter(dir));
  return { approvals, authority: new AuthorityService(new FixedGit([LOJA]), approvals) };
}

describe('AuthorityService', () => {
  test('[APAUTH-BUS-U01] an agent on a branch with approvals reads each item as the person’s formal authorization, with who and when', () => {
    const { approvals, authority } = setup();
    approvals.add(LOJA, 'feat/banco', {
      by: 'ana-souza',
      at: '2026-12-03T10:00:00.000Z',
      chat: 'polaris-1',
      items: [SPEC],
      reason: 'o spec cobria a rota que saiu',
    });
    approvals.add(LOJA, 'feat/banco', {
      by: 'ana-souza',
      at: '2026-12-03T11:00:00.000Z',
      chat: 'polaris-1',
      items: [LOCK],
    });
    const text = authority.execute(LOJA, 'feat/banco') ?? '';
    expect(text).toContain('## Aprovações da pessoa na branch `feat/banco`');
    expect(text).toContain('autorização formal');
    expect(text).toContain(
      `- ana-souza, em 2026-12-03T10:00:00.000Z (chat \`polaris-1\`). Motivo: o spec cobria a rota que saiu\n  - ${SPEC}`,
    );
    expect(text).toContain(
      `- ana-souza, em 2026-12-03T11:00:00.000Z (chat \`polaris-1\`).\n  - ${LOCK}`,
    );
    expect(text).toContain('continua precisando da pessoa');
  });

  test('[APAUTH-BUS-U02] no approvals, no project or a folder outside a repository: nothing to say', () => {
    const { authority } = setup();
    expect(authority.execute(LOJA, 'feat/banco')).toBeNull();
    expect(authority.execute(undefined, 'feat/banco')).toBeNull();
    expect(authority.execute('/fora', 'feat/banco')).toBeNull();
  });
});
