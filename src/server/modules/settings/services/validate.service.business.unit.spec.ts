import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { Entry } from '../../../shared/providers/documents/documents.provider';
import { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { RegistryRepository } from '../../connections/repositories/registry.repository';
import { LayoutRepository } from '../repositories/layout.repository';
import { ValidateService } from './validate.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-validate-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

type Files = Readonly<Record<string, string>>;

function folder(files: Files): string {
  const dir = root();
  Object.entries(files).forEach(([path, text]) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  });
  return dir;
}

const unreadable: AppError = { code: 'unreadable', message: 'Sem acesso à pasta.' };

/** Uma pasta que não se deixa listar. */
class UnlistableAdapter extends FsAdapter {
  override list(_folder: string): Result<readonly Entry[], AppError> {
    return fail(unreadable);
  }
}

/** O serviço sobre uma pasta de configuração e uma privada com os arquivos dados. */
function service(config: Files, secret: Files): ValidateService {
  const configDir = folder(config);
  const secretDir = folder(secret);
  return new ValidateService(
    new LayoutRepository(new FsAdapter(configDir)),
    new DefinitionsRepository(new FsAdapter(configDir), new FsAdapter('/')),
    new RegistryRepository(new FsAdapter(secretDir)),
    new BindingsRepository(new FsAdapter(secretDir)),
  );
}

const REVIEWER =
  '---\nname: Revisor\nruntime:\n  provider: claude-code\n  model: sonnet\n  effort: low\n  permissionMode: plan\n---\nRevise.';
const WRITER =
  '---\nname: Escritor\nruntime:\n  provider: codex\n  model: gpt-5\n  reasoningEffort: low\n  approvalPolicy: never\n  sandbox: read-only\n---\nEscreva.';
const CONNECTIONS =
  'version: 1\nconnections:\n  - id: work\n    provider: claude-code\n    label: Trabalho\n    auth: subscription\n  - id: home\n    provider: codex\n    label: Casa\n    auth: api-key\n';

const config: Files = {
  'config/appearance.yaml': 'version: 1\n',
  '.gitignore': '',
  'agents/reviewer/agent.md': REVIEWER,
  'agents/writer/agent.md': WRITER,
};

describe('ValidateService', () => {
  test('[STVALS-BUS-U01] folders in the expected format have no findings', () => {
    expect(
      service(config, {
        'connections.yaml': CONNECTIONS,
        'bindings.yaml': 'version: 1\nagents:\n  reviewer: work\n  writer: home\n',
      }).execute(),
    ).toStrictEqual({ ok: true, value: { findings: [] } });
  });

  test('[STVALS-BUS-U02] empty folders have no findings', () => {
    expect(service({}, {}).execute()).toStrictEqual({ ok: true, value: { findings: [] } });
  });

  test('[STVALS-BUS-U03] reports every file out of format, in both folders', () => {
    expect(
      service(
        {
          'config/appearance.yaml': 'version: 2\n',
          'notes.md': '',
          'agents/broken/agent.md': '---\nname: Quebrado\n---\n',
          'agents/writer/agent.md': WRITER,
        },
        { 'connections.yaml': 'version: 1\n', 'bindings.yaml': 'agents: {}\n' },
      ).execute(),
    ).toStrictEqual({
      ok: true,
      value: {
        findings: [
          {
            scope: 'config',
            path: 'config/appearance.yaml',
            message: 'config/appearance.yaml: version: Invalid input: expected 1',
          },
          {
            scope: 'config',
            path: 'notes.md',
            message: 'Não pertence à pasta de configuração (só config/, agents/, rooms/ e chats/).',
          },
          {
            scope: 'config',
            path: 'agents/broken/agent.md',
            message:
              'agents/broken/agent.md: runtime: Invalid input: expected object, received undefined',
          },
          {
            scope: 'private',
            path: 'connections.yaml',
            message:
              'connections.yaml: connections: Invalid input: expected array, received undefined',
          },
          {
            scope: 'private',
            path: 'bindings.yaml',
            message: 'bindings.yaml: version: Invalid input: expected 1',
          },
        ],
      },
    });
  });

  test('[STVALS-BUS-U04] reports bindings to a missing agent, to a missing connection and across providers', () => {
    expect(
      service(config, {
        'connections.yaml': CONNECTIONS,
        'bindings.yaml': 'version: 1\nagents:\n  ghost: work\n  reviewer: lab\n  writer: work\n',
      }).execute(),
    ).toStrictEqual({
      ok: true,
      value: {
        findings: [
          {
            scope: 'private',
            path: 'bindings.yaml',
            message: 'O agente ghost não existe (ou não é válido).',
          },
          {
            scope: 'private',
            path: 'bindings.yaml',
            message: 'A conta lab, ligada ao agente reviewer, não existe.',
          },
          {
            scope: 'private',
            path: 'bindings.yaml',
            message: 'O agente writer roda no codex, mas está ligado à conta work, do claude-code.',
          },
        ],
      },
    });
  });

  test('[STVALS-BUS-U05] with an invalid connections.yaml, every bound connection is missing', () => {
    expect(
      service(config, {
        'connections.yaml': 'version: 1\nconnections: none\n',
        'bindings.yaml': 'version: 1\nagents:\n  writer: home\n',
      }).execute(),
    ).toStrictEqual({
      ok: true,
      value: {
        findings: [
          {
            scope: 'private',
            path: 'connections.yaml',
            message:
              'connections.yaml: connections: Invalid input: expected array, received string',
          },
          {
            scope: 'private',
            path: 'bindings.yaml',
            message: 'A conta home, ligada ao agente writer, não existe.',
          },
        ],
      },
    });
  });

  test('[STVALS-BUS-U06] with folders that cannot be listed, every bound agent is missing', () => {
    const configDir = folder(config);
    const secretDir = folder({
      'connections.yaml': CONNECTIONS,
      'bindings.yaml': 'version: 1\nagents:\n  writer: home\n',
    });
    const validate = new ValidateService(
      new LayoutRepository(new UnlistableAdapter(configDir)),
      new DefinitionsRepository(new UnlistableAdapter(configDir), new FsAdapter('/')),
      new RegistryRepository(new FsAdapter(secretDir)),
      new BindingsRepository(new FsAdapter(secretDir)),
    );
    expect(validate.execute()).toStrictEqual({
      ok: true,
      value: {
        findings: [
          { scope: 'config', path: 'agents', message: 'Sem acesso à pasta.' },
          {
            scope: 'private',
            path: 'bindings.yaml',
            message: 'O agente writer não existe (ou não é válido).',
          },
        ],
      },
    });
  });
});
