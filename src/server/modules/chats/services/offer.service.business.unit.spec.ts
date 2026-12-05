import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { RuntimeService } from '../../connections/services/runtime.service';
import { OfferService } from './offer.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-offer-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A conversa que recebe a ferramenta, no Codex. */
const CALLER: Chat = {
  id: 'pessoa',
  title: '',
  runtime: {
    provider: 'codex',
    model: 'gpt-6-luna',
    reasoningEffort: 'high',
    approvalPolicy: 'never',
    sandbox: 'workspace-write',
  },
  createdAt: '2026-12-05T10:00:00.000Z',
};

/** O serviço com a conta dada (nenhuma: sem conta) e os dois harnesses do mock registrados. */
function offer(accounts: readonly Parameters<RegistryRepository['add']>[0][]) {
  const registry = new RegistryRepository(new FsAdapter(root()));
  accounts.forEach((account) => registry.add(account));
  const runtimes = new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' }));
  return new OfferService(registry, runtimes);
}

describe('OfferService', () => {
  test('[CHOFFR-BUS-U01] offers the accounts and describes only the harnesses that have one, with their models', () => {
    const codex = { id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'api-key' } as const;
    const offered = offer([codex]).execute(CALLER);
    expect(offered.ok && offered.value?.accounts).toStrictEqual([codex]);
    // Depois do que a ferramenta faz: os harnesses com conta e o da conversa.
    expect(offered.ok && offered.value?.description.split('\n\n').slice(4)).toStrictEqual([
      'Provedores com conta conectada:\n- `codex` (Codex): contas `codex-casa` (Casa); modelos `gpt-6.2-sol` (GPT-6.2 Sol), `gpt-6.2-astra` (GPT-6.2 Astra), `gpt-6.1-terra` (GPT-6.1 Terra), `gpt-6-luna` (GPT-6 Luna).',
      'Esta conversa roda no `codex`, com `gpt-6-luna`: sem `provider`, o subagente usa o mesmo provedor, modelo, esforço e conta.',
    ]);
  });

  test('[CHOFFR-BUS-U02] with no account connected there is nothing to offer', () => {
    expect(offer([]).execute(CALLER)).toStrictEqual({ ok: true, value: null });
  });
});
