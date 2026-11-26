import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { SafeStorageAdapter, type Cipher } from './safe-storage.adapter';

const roots: string[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-secrets-'));
  roots.push(root);
  return root;
}

function refusal(name: string): unknown {
  return {
    ok: false,
    error: { code: 'invalid-name', message: `"${name}" não é um nome de segredo (kebab-case).` },
  };
}

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Uma criptografia reversível de mentira: o texto ao contrário, com um prefixo. */
function reversing(available = true): Cipher {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (value) => Buffer.from(`enc:${value.split('').toReversed().join('')}`),
    decryptString: (encrypted) => encrypted.toString().slice(4).split('').toReversed().join(''),
  };
}

describe('SafeStorageAdapter', () => {
  test('[SAFE-BUS-U01] saves the secret encrypted in <name>.bin, creating the folder', () => {
    const folder = join(tempFolder(), 'private', 'secrets');
    const secrets = new SafeStorageAdapter(reversing(), folder);
    expect(secrets.save('claude-main', 'sk-123')).toStrictEqual({ ok: true, value: 'claude-main' });
    expect(readFileSync(join(folder, 'claude-main.bin'), 'utf8')).toBe('enc:321-ks');
  });

  test('[SAFE-BUS-U02] only the owner can read or write the file of a secret', () => {
    const folder = tempFolder();
    new SafeStorageAdapter(reversing(), folder).save('a1', 'x');
    expect(statSync(join(folder, 'a1.bin')).mode & 0o777).toBe(0o600);
  });

  test('[SAFE-BUS-U03] reads the secret back, decrypted', () => {
    const secrets = new SafeStorageAdapter(reversing(), tempFolder());
    secrets.save('codex-2', 'sk-abc');
    expect(secrets.read('codex-2')).toStrictEqual({ ok: true, value: 'sk-abc' });
  });

  test('[SAFE-BUS-U04] without the system keyring nothing is saved', () => {
    const folder = join(tempFolder(), 'secrets');
    const secrets = new SafeStorageAdapter(reversing(false), folder);
    expect(secrets.save('claude-main', 'sk-123')).toStrictEqual({
      ok: false,
      error: {
        code: 'encryption-unavailable',
        message: 'O sistema não oferece um chaveiro para criptografar a chave: ela não foi salva.',
      },
    });
    expect(existsSync(folder)).toBe(false);
  });

  test('[SAFE-BUS-U05] a secret that was never saved is not-found', () => {
    const secrets = new SafeStorageAdapter(reversing(), tempFolder());
    expect(secrets.read('claude-main')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "claude-main".' },
    });
  });

  test('[SAFE-BUS-U06] removes the secret, and nothing when there is none', () => {
    const folder = tempFolder();
    const secrets = new SafeStorageAdapter(reversing(), folder);
    secrets.save('claude-main', 'sk-123');
    expect(secrets.remove('claude-main')).toStrictEqual({ ok: true, value: 'claude-main' });
    expect(secrets.remove('claude-main')).toStrictEqual({ ok: true, value: 'claude-main' });
    expect(existsSync(join(folder, 'claude-main.bin'))).toBe(false);
  });

  test('[SAFE-BUS-U07] refuses a name that is not kebab-case in every operation', () => {
    const root = tempFolder();
    const folder = join(root, 'secrets');
    const secrets = new SafeStorageAdapter(reversing(), folder);
    expect(secrets.save('../x', 'sk')).toStrictEqual(refusal('../x'));
    expect(secrets.read('a/..')).toStrictEqual(refusal('a/..'));
    expect(secrets.remove('Main')).toStrictEqual(refusal('Main'));
    expect(
      ['a--b', 'a-', '-a', '', 'a_b', 'a b'].map((name) => secrets.save(name, 'sk')),
    ).toStrictEqual(['a--b', 'a-', '-a', '', 'a_b', 'a b'].map(refusal));
    expect(existsSync(join(root, 'x.bin'))).toBe(false);
  });

  test('[SAFE-BUS-U08] accepts names with digits and several parts', () => {
    const secrets = new SafeStorageAdapter(reversing(), tempFolder());
    expect(['a', '42', 'claude-main-2'].map((name) => secrets.save(name, name))).toStrictEqual([
      { ok: true, value: 'a' },
      { ok: true, value: '42' },
      { ok: true, value: 'claude-main-2' },
    ]);
  });
});
