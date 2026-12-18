import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, assert, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { Entry } from '../../../shared/providers/documents/documents.provider';
import { FixedMock } from '../../../shared/providers/home/mocks/fixed.mock';
import { DefinitionsRepository } from './definitions.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-definitions-'));
  roots.push(dir);
  return dir;
}

function put(dir: string, path: string, text: string): void {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const REVIEWER = [
  '---',
  'name: Revisor',
  'description: Revisa os PRs.',
  'runtime:',
  '  provider: claude-code',
  '  model: sonnet',
  '  effort: high',
  '  permissionMode: plan',
  '  allowedTools: [Read]',
  '---',
  '',
  'Você revisa código.',
  '',
].join('\n');

const WRITER = [
  '---',
  'name: Escritor',
  'runtime:',
  '  provider: codex',
  '  model: gpt-5',
  '  reasoningEffort: medium',
  '  approvalPolicy: never',
  '  sandbox: workspace-write',
  '---',
  'Você escreve.',
].join('\n');

const reviewer: Agent = {
  name: 'Revisor',
  description: 'Revisa os PRs.',
  runtime: {
    provider: 'claude-code',
    model: 'sonnet',
    effort: 'high',
    permissionMode: 'plan',
    allowedTools: ['Read'],
    disallowedTools: [],
  },
  slug: 'reviewer',
  systemPrompt: 'Você revisa código.\n',
};

/** O revisor como o arquivo o tem: a lista que ele não escreve fica de fora (o adapter a preenche ao rodar). */
const reviewerRead: Agent = {
  ...reviewer,
  runtime: {
    provider: 'claude-code',
    model: 'sonnet',
    effort: 'high',
    permissionMode: 'plan',
    allowedTools: ['Read'],
  },
};

const writer: Agent = {
  name: 'Escritor',
  description: '',
  runtime: {
    provider: 'codex',
    model: 'gpt-5',
    reasoningEffort: 'medium',
    approvalPolicy: 'never',
    sandbox: 'workspace-write',
  },
  slug: 'writer',
  systemPrompt: 'Você escreve.',
};

const unreadable: AppError = { code: 'unreadable', message: 'Sem acesso à pasta.' };

/** Uma pasta que não se deixa listar. */
class UnlistableAdapter extends FsAdapter {
  override list(_folder: string): Result<readonly Entry[], AppError> {
    return fail(unreadable);
  }
}

/** Uma pasta em que nada se escreve nem se apaga. */
class ReadOnlyAdapter extends FsAdapter {
  override writeMarkdown(_path: string): Result<string, AppError> {
    return fail(unreadable);
  }

  override remove(_path: string): Result<string, AppError> {
    return fail(unreadable);
  }
}

describe('DefinitionsRepository', () => {
  test('[AGDEFR-BUS-U01] reads an agent: the frontmatter, with defaults, and the body as the system prompt', () => {
    const dir = root();
    put(dir, 'agents/reviewer/agent.md', REVIEWER);
    put(dir, 'agents/writer/agent.md', WRITER);
    const repository = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(repository.read('reviewer')).toStrictEqual({ ok: true, value: reviewerRead });
    expect(repository.read('writer')).toStrictEqual({ ok: true, value: writer });
  });

  test('[AGDEFR-BUS-U02] refuses a name that is not kebab-case without touching the disk', () => {
    const repository = new DefinitionsRepository(new UnlistableAdapter(root()), new FsAdapter('/'));
    expect(repository.read('../Revisor')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-slug',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[AGDEFR-BUS-U03] an agent without a file is not found', () => {
    const repository = new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/'));
    expect(repository.read('ghost')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'agents/ghost/agent.md não existe.' },
    });
  });

  test('[AGDEFR-BUS-U04] a file without a frontmatter is not an agent', () => {
    const dir = root();
    put(dir, 'agents/plain/agent.md', 'Só texto.');
    expect(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')).read('plain'),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message: 'agents/plain/agent.md não começa com um frontmatter (---).',
      },
    });
  });

  test('[AGDEFR-BUS-U05] a frontmatter outside the schema names the file and the problem, ignoring an unknown field', () => {
    const dir = root();
    put(
      dir,
      'agents/mixed/agent.md',
      [
        '---',
        'name: Misto',
        'color: red',
        'attempts: 20',
        'runtime:',
        '  provider: codex',
        '  model: gpt-5',
        '  effort: high',
        '  reasoningEffort: medium',
        '  approvalPolicy: never',
        '  sandbox: workspace-write',
        '---',
        'Prompt.',
      ].join('\n'),
    );
    expect(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')).read('mixed'),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-agent',
        message: 'agents/mixed/agent.md: attempts: Too big: expected number to be <=10',
      },
    });
  });

  test('[AGDEFR-BUS-U06] lists the valid agents and reports every entry that is not one', () => {
    const dir = root();
    put(dir, 'agents/reviewer/agent.md', REVIEWER);
    put(dir, 'agents/writer/agent.md', WRITER);
    put(dir, 'agents/broken/agent.md', '---\nname: Quebrado\n---\nPrompt.');
    put(dir, 'agents/notes.txt', 'Anotações.');
    put(dir, 'agents/Bad_Name/agent.md', REVIEWER);
    mkdirSync(join(dir, 'agents/drafts'));
    expect(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')).list()).toStrictEqual({
      ok: true,
      value: {
        agents: [reviewerRead, writer],
        invalid: [
          {
            scope: 'config',
            path: 'agents/Bad_Name/agent.md',
            message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
          },
          {
            scope: 'config',
            path: 'agents/broken/agent.md',
            message:
              'agents/broken/agent.md: runtime: Invalid input: expected object, received undefined',
          },
          {
            scope: 'config',
            path: 'agents/drafts/agent.md',
            message: 'agents/drafts/agent.md não existe.',
          },
          {
            scope: 'config',
            path: 'agents/notes.txt',
            message: 'agents/notes.txt: a pasta agents só guarda uma pasta por agente.',
          },
        ],
      },
    });
  });

  test('[AGDEFR-BUS-U07] without the agents folder there is nothing to list', () => {
    expect(
      new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/')).list(),
    ).toStrictEqual({
      ok: true,
      value: { agents: [], invalid: [] },
    });
  });

  test('[AGDEFR-BUS-U08] a folder that cannot be listed fails the listing', () => {
    expect(
      new DefinitionsRepository(new UnlistableAdapter(root()), new FsAdapter('/')).list(),
    ).toStrictEqual({
      ok: false,
      error: unreadable,
    });
  });

  test('[AGDEFR-BUS-U09] writes the agent as frontmatter plus the system prompt, and reads it back', () => {
    const dir = root();
    const repository = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(repository.write(reviewer)).toStrictEqual({ ok: true, value: reviewer });
    expect(readFileSync(join(dir, 'agents/reviewer/agent.md'), 'utf8')).toBe(
      [
        '---',
        'version: 2',
        'name: Revisor',
        'description: Revisa os PRs.',
        'runtime:',
        '  provider: claude-code',
        '  model: sonnet',
        '  effort: high',
        '  permissionMode: plan',
        '  allowedTools:',
        '    - Read',
        '  disallowedTools: []',
        '---',
        '',
        'Você revisa código.',
        '',
      ].join('\n'),
    );
    expect(repository.read('reviewer')).toStrictEqual({ ok: true, value: reviewer });
  });

  test('[AGDEFR-BUS-U10] a write the disk refuses fails the same way', () => {
    expect(
      new DefinitionsRepository(new ReadOnlyAdapter(root()), new FsAdapter('/')).write(writer),
    ).toStrictEqual({
      ok: false,
      error: unreadable,
    });
  });

  test('[AGDEFR-BUS-U11] removes the whole folder of an agent, memories included, and answers its name', () => {
    const dir = root();
    put(dir, 'agents/writer/agent.md', WRITER);
    put(dir, 'agents/writer/memories/note.md', 'Lembrar.');
    expect(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')).remove('writer'),
    ).toStrictEqual({
      ok: true,
      value: 'writer',
    });
    expect(existsSync(join(dir, 'agents/writer/agent.md'))).toBe(false);
    expect(existsSync(join(dir, 'agents/writer'))).toBe(false);
  });

  test('[AGDEFR-BUS-U12] does not remove what is not a valid agent', () => {
    const dir = root();
    put(dir, 'agents/broken/agent.md', 'Sem frontmatter.');
    const repository = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(repository.remove('broken')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message: 'agents/broken/agent.md não começa com um frontmatter (---).',
      },
    });
    expect(existsSync(join(dir, 'agents/broken/agent.md'))).toBe(true);
  });

  test('[AGDEFR-BUS-U13] a removal the disk refuses fails the same way', () => {
    const dir = root();
    put(dir, 'agents/writer/agent.md', WRITER);
    expect(
      new DefinitionsRepository(new ReadOnlyAdapter(dir), new FsAdapter('/')).remove('writer'),
    ).toStrictEqual({
      ok: false,
      error: unreadable,
    });
  });

  test('[AGDEFR-BUS-U14] refuses to write an agent whose name would leave the agents folder', () => {
    const dir = root();
    const definitions = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(definitions.write({ ...reviewer, slug: '../escape' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-slug',
        message: '(raiz): Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(existsSync(join(dir, 'escape.md'))).toBe(false);
  });

  test('[AGDEFR-BUS-U15] a new agent is a folder with its agent.md and an empty memories folder', () => {
    const dir = root();
    expect(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')).write(writer),
    ).toStrictEqual({
      ok: true,
      value: writer,
    });
    expect(readdirSync(join(dir, 'agents'))).toStrictEqual(['writer']);
    expect(readdirSync(join(dir, 'agents/writer')).toSorted()).toStrictEqual([
      'agent.md',
      'memories',
    ]);
    expect(readdirSync(join(dir, 'agents/writer/memories'))).toStrictEqual([]);
  });

  test('[AGDEFR-BUS-U16] rewriting an agent keeps what its memories folder already holds', () => {
    const dir = root();
    put(dir, 'agents/writer/memories/note.md', 'Lembrar.');
    const repository = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(repository.write(writer)).toStrictEqual({ ok: true, value: writer });
    expect(readFileSync(join(dir, 'agents/writer/memories/note.md'), 'utf8')).toBe('Lembrar.');
  });

  test('[AGDEFR-BUS-U17] with a project, the agents live in its .verbo, apart from the config folder', () => {
    const config = root();
    const project = root();
    const repository = new DefinitionsRepository(new FsAdapter(config), new FsAdapter('/'));
    expect(repository.write(reviewer, project)).toStrictEqual({ ok: true, value: reviewer });
    expect(existsSync(join(project, '.verbo/agents/reviewer/agent.md'))).toBe(true);
    expect(existsSync(join(project, '.verbo/agents/reviewer/memories'))).toBe(true);
    expect(repository.read('reviewer', project)).toStrictEqual({ ok: true, value: reviewer });
    expect(repository.list()).toStrictEqual({ ok: true, value: { agents: [], invalid: [] } });
    expect(repository.list(project)).toStrictEqual({
      ok: true,
      value: { agents: [reviewer], invalid: [] },
    });
    expect(repository.remove('reviewer', project)).toStrictEqual({ ok: true, value: 'reviewer' });
    expect(existsSync(join(project, '.verbo/agents/reviewer'))).toBe(false);
  });

  test('[AGDEFR-BUS-U18] a problem in a project points the file from the root of the project', () => {
    const project = root();
    put(project, '.verbo/agents/broken/agent.md', '---\nname: Quebrado\n---\n');
    const listed = new DefinitionsRepository(new FsAdapter(root()), new FsAdapter('/')).list(
      project,
    );
    expect(listed).toStrictEqual({
      ok: true,
      value: {
        agents: [],
        invalid: [
          {
            scope: 'project',
            path: '.verbo/agents/broken/agent.md',
            message:
              '.verbo/agents/broken/agent.md: runtime: Invalid input: expected object, received undefined',
          },
        ],
      },
    });
  });

  test('[AGDEFR-BUS-U19] the evals folder holds the scripts of the agent: written exactly as given, read back, and one with its path', () => {
    const dir = root();
    const definitions = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    put(dir, 'agents/revisor/agent.md', REVIEWER);
    expect(definitions.scripts('revisor')).toStrictEqual({ ok: true, value: {} });
    definitions.writeScripts('revisor', { 'lint.sh': 'pnpm lint\n', 'velho.sh': 'x' });
    expect(
      definitions.writeScripts('revisor', {
        'lint.sh': '#!/bin/sh\npnpm lint\n',
        'tipos.sh': 'tsc\n',
      }),
    ).toStrictEqual({
      ok: true,
      value: ['lint.sh', 'tipos.sh'],
    });
    expect(definitions.scripts('revisor')).toStrictEqual({
      ok: true,
      value: { 'lint.sh': '#!/bin/sh\npnpm lint\n', 'tipos.sh': 'tsc\n' },
    });
    expect(readdirSync(join(dir, 'agents/revisor/evals')).toSorted()).toStrictEqual([
      'lint.sh',
      'tipos.sh',
    ]);
    expect(definitions.script('revisor', 'lint.sh')).toStrictEqual({
      ok: true,
      value: { path: join(dir, 'agents/revisor/evals/lint.sh'), text: '#!/bin/sh\npnpm lint\n' },
    });
  });

  test('[AGDEFR-BUS-U20] a script name that would leave the evals folder, or that does not exist, is refused', () => {
    const dir = root();
    const definitions = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    put(dir, 'agents/revisor/agent.md', REVIEWER);
    expect(definitions.writeScripts('revisor', { '../fuga.sh': 'x' }).ok).toBe(false);
    expect(definitions.script('revisor', '../agent.md').ok).toBe(false);
    expect(definitions.script('revisor', 'sumido.sh').ok).toBe(false);
    expect(definitions.scripts('../fora').ok).toBe(false);
    expect(existsSync(join(dir, 'agents/fuga.sh'))).toBe(false);
  });

  test('[AGDEFR-BUS-U21] saving with the revision it was opened at refuses to overwrite a later change', () => {
    const dir = root();
    const definitions = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    definitions.write(reviewer);
    const opened = definitions.revisions();
    assert(opened.ok);
    const revision = opened.value['reviewer'];
    expect(definitions.write({ ...reviewer, description: 'Outra.' }, undefined, revision).ok).toBe(
      true,
    );
    expect(definitions.write(reviewer, undefined, revision)).toStrictEqual({
      ok: false,
      error: {
        code: 'stale-agent',
        message: 'agents/reviewer/agent.md mudou depois de aberto: abra de novo antes de salvar.',
      },
    });
    const now = definitions.revisions();
    assert(now.ok);
    expect(Object.keys(now.value)).toStrictEqual(['reviewer']);
    expect(definitions.write(reviewer, undefined, now.value['reviewer'])).toStrictEqual({
      ok: true,
      value: reviewer,
    });
  });

  test('[AGDEFR-BUS-U22] an agent written with the shape of a star is read with the icon closest to it', () => {
    const dir = root();
    mkdirSync(join(dir, 'agents/vega'), { recursive: true });
    writeFileSync(
      join(dir, 'agents/vega/agent.md'),
      [
        '---',
        'version: 1',
        'name: Vega',
        'description: ""',
        'codename: Vega',
        'avatar:',
        '  shape: hexa',
        '  color: cyan',
        'runtime:',
        '  provider: claude-code',
        '  model: sonnet',
        '  effort: high',
        '  permissionMode: plan',
        '  allowedTools: []',
        '  disallowedTools: []',
        '---',
        '',
        'Revise.',
        '',
      ].join('\n'),
    );
    const read = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')).read('vega');
    assert(read.ok);
    expect(read.value.avatar).toStrictEqual({ icon: 'hexagon', color: 'cyan' });
  });

  test('[AGDEFR-BUS-U23] the agents of a folder of a context live in the .verbo of its primary', () => {
    const primary = root();
    const member = root();
    put(primary, '.verbo/agents/reviewer/agent.md', REVIEWER);
    const repository = new DefinitionsRepository(
      new FsAdapter(root()),
      new FsAdapter('/'),
      new FixedMock({ [member]: primary }),
    );
    expect(repository.read('reviewer', member)).toStrictEqual(repository.read('reviewer', primary));
    expect(repository.read('reviewer', member).ok).toBe(true);
    expect(existsSync(join(member, '.verbo'))).toBe(false);
  });

  test('[AGDEFR-BUS-U24] the option to ask the person for approvals is written in the version 2 file and read back, and a file without it reads without it', () => {
    const dir = root();
    put(dir, 'agents/reviewer/agent.md', REVIEWER);
    const repository = new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'));
    expect(repository.read('reviewer')).toStrictEqual({ ok: true, value: reviewerRead });
    const asking: Agent = { ...writer, requestApproval: true };
    expect(repository.write(asking)).toStrictEqual({ ok: true, value: asking });
    expect(readFileSync(join(dir, 'agents/writer/agent.md'), 'utf8')).toBe(
      [
        '---',
        'version: 2',
        'name: Escritor',
        'description: ""',
        'runtime:',
        '  provider: codex',
        '  model: gpt-5',
        '  reasoningEffort: medium',
        '  approvalPolicy: never',
        '  sandbox: workspace-write',
        'requestApproval: true',
        '---',
        '',
        'Você escreve.',
      ].join('\n'),
    );
    expect(repository.read('writer')).toStrictEqual({ ok: true, value: asking });
  });
});
