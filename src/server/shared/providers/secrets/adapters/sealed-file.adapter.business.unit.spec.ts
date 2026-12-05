import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { SealedFileAdapter } from './sealed-file.adapter';

const roots: string[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-sealed-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function refusal(name: string): unknown {
  return {
    ok: false,
    error: { code: 'invalid-name', message: `"${name}" não é um nome de segredo (kebab-case).` },
  };
}

/** Um cofre numa pasta temporária: os segredos em `vault/` e a chave em `keys/vault.key`. */
function vault(): { secrets: SealedFileAdapter; folder: string; keyFile: string } {
  const root = tempFolder();
  const folder = join(root, 'vault');
  const keyFile = join(root, 'keys', 'vault.key');
  return { secrets: new SealedFileAdapter(folder, keyFile), folder, keyFile };
}

describe('SealedFileAdapter', () => {
  test('[SEALED-BUS-U01] saves the secret sealed in <name>.sec and reads it back', () => {
    const { secrets, folder } = vault();
    expect(secrets.save('claude-main', 'sk-123')).toStrictEqual({ ok: true, value: 'claude-main' });
    expect(readFileSync(join(folder, 'claude-main.sec')).includes('sk-123')).toBe(false);
    expect(readFileSync(join(folder, 'claude-main.sec')).subarray(0, 4).toString()).toBe('VRB1');
    expect(secrets.read('claude-main')).toStrictEqual({ ok: true, value: 'sk-123' });
  });

  test('[SEALED-BUS-U02] the key is created once, 32 bytes, only for the owner', () => {
    const { secrets, folder, keyFile } = vault();
    secrets.save('a1', 'x');
    const key = readFileSync(keyFile);
    secrets.save('a2', 'y');
    expect(key.length).toBe(32);
    expect(readFileSync(keyFile).equals(key)).toBe(true);
    expect(statSync(keyFile).mode & 0o777).toBe(0o600);
    expect(statSync(join(folder, 'a1.sec')).mode & 0o777).toBe(0o600);
  });

  test('[SEALED-BUS-U03] another adapter on the same key file opens the secret', () => {
    const { secrets, folder, keyFile } = vault();
    secrets.save('codex-2', 'sk-abc');
    expect(new SealedFileAdapter(folder, keyFile).read('codex-2')).toStrictEqual({
      ok: true,
      value: 'sk-abc',
    });
  });

  test('[SEALED-BUS-U04] a tampered file is unreadable-secret, never half read', () => {
    const { secrets, folder } = vault();
    secrets.save('claude-main', 'sk-123');
    const file = join(folder, 'claude-main.sec');
    const data = readFileSync(file);
    writeFileSync(
      file,
      Buffer.concat([data.subarray(0, -1), Buffer.from([~data.readUInt8(data.length - 1) & 0xff])]),
    );
    expect(secrets.read('claude-main')).toStrictEqual({
      ok: false,
      error: {
        code: 'unreadable-secret',
        message: 'O segredo "claude-main" não abre com a chave do cofre.',
      },
    });
  });

  test('[SEALED-BUS-U05] a file without the header or too short is unreadable-secret', () => {
    const { secrets, folder } = vault();
    secrets.save('a', 'x');
    writeFileSync(join(folder, 'b.sec'), 'XXXX'.repeat(10));
    writeFileSync(join(folder, 'c.sec'), 'VRB1');
    expect([secrets.read('b'), secrets.read('c')]).toStrictEqual([
      {
        ok: false,
        error: {
          code: 'unreadable-secret',
          message: 'O segredo "b" não abre com a chave do cofre.',
        },
      },
      {
        ok: false,
        error: {
          code: 'unreadable-secret',
          message: 'O segredo "c" não abre com a chave do cofre.',
        },
      },
    ]);
  });

  test('[SEALED-BUS-U06] a key file of the wrong size is invalid-key', () => {
    const { secrets, keyFile } = vault();
    secrets.save('a', 'x');
    writeFileSync(keyFile, 'short');
    expect(secrets.read('a')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-key', message: `A chave do cofre (${keyFile}) não serve.` },
    });
    expect(secrets.save('b', 'y')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-key', message: `A chave do cofre (${keyFile}) não serve.` },
    });
  });

  test('[SEALED-BUS-U07] a secret that was never saved is not-found, without creating a key', () => {
    const { secrets, keyFile } = vault();
    expect(secrets.read('claude-main')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "claude-main".' },
    });
    expect(existsSync(keyFile)).toBe(false);
  });

  test('[SEALED-BUS-U08] removes the secret, and nothing when there is none', () => {
    const { secrets, folder } = vault();
    secrets.save('claude-main', 'sk-123');
    expect(secrets.remove('claude-main')).toStrictEqual({ ok: true, value: 'claude-main' });
    expect(secrets.remove('claude-main')).toStrictEqual({ ok: true, value: 'claude-main' });
    expect(existsSync(join(folder, 'claude-main.sec'))).toBe(false);
  });

  test('[SEALED-BUS-U09] refuses a name that is not kebab-case in every operation', () => {
    const { secrets, keyFile } = vault();
    expect(secrets.save('../x', 'sk')).toStrictEqual(refusal('../x'));
    expect(secrets.read('a/..')).toStrictEqual(refusal('a/..'));
    expect(secrets.remove('Main')).toStrictEqual(refusal('Main'));
    expect(['a--b', '-a', '', 'a_b'].map((name) => secrets.save(name, 'sk'))).toStrictEqual(
      ['a--b', '-a', '', 'a_b'].map(refusal),
    );
    expect(existsSync(keyFile)).toBe(false);
  });

  test('[SEALED-BUS-U10] two adapters that both find no key end up on the same one', () => {
    const { folder, keyFile } = vault();
    const first = new SealedFileAdapter(folder, keyFile);
    const second = new SealedFileAdapter(folder, keyFile);
    expect(first.save('a', 'x')).toStrictEqual({ ok: true, value: 'a' });
    expect(second.save('b', 'y')).toStrictEqual({ ok: true, value: 'b' });
    expect(first.read('b')).toStrictEqual({ ok: true, value: 'y' });
    expect(second.read('a')).toStrictEqual({ ok: true, value: 'x' });
  });

  test('[SEALED-BUS-U11] a key that cannot be created is vault-failed, never a thrown error', () => {
    const root = tempFolder();
    writeFileSync(join(root, 'keys'), 'um arquivo no lugar da pasta');
    const keyFile = join(root, 'keys', 'vault.key');
    const saved = new SealedFileAdapter(join(root, 'vault'), keyFile).save('a', 'x');
    expect(saved.ok).toBe(false);
    expect(!saved.ok && saved.error.code).toBe('vault-failed');
  });

  test('[SEALED-BUS-U12] saving again replaces the whole file, with nothing left beside it', () => {
    const { secrets, folder } = vault();
    secrets.save('claude-main', 'sk-1');
    secrets.save('claude-main', 'sk-2');
    expect(readdirSync(folder)).toStrictEqual(['claude-main.sec']);
    expect(secrets.read('claude-main')).toStrictEqual({ ok: true, value: 'sk-2' });
  });
});
