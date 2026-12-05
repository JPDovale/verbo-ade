import { describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../server/shared/providers/harness/mocks/scripted.mock';
import {
  autonomyOf,
  composerMisfit,
  effortOf,
  harnessEffortOf,
  harnessIdSchema,
  misfit,
  retune,
  runtimeSchema,
  settingOf,
  stored,
  translate,
  unfit,
  type HarnessDescriptor,
  type Runtime,
} from './harness.schema';

/** Os dois harnesses como os adapters se declaram: um com regras por ferramenta, outro sem. */
const [CLAUDE, CODEX] = ScriptedMock.harnesses as [HarnessDescriptor, HarnessDescriptor];

const claude: Runtime = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'xhigh',
  permissionMode: 'acceptEdits',
  allowedTools: ['Read'],
  disallowedTools: [],
};

const codex: Runtime = {
  provider: 'codex',
  model: 'gpt-6-luna',
  reasoningEffort: 'minimal',
  approvalPolicy: 'never',
  sandbox: 'danger-full-access',
  networkAccess: true,
  webSearch: 'live',
};

/** Uma escolha do harness pela chave dela no runtime. */
function settingIn(harness: HarnessDescriptor, key: string): HarnessDescriptor['settings'][number] {
  const setting = harness.settings.find((one) => one.key === key);
  if (!setting) throw new Error(`${harness.id} não declara ${key}`);
  return setting;
}

describe('harness schema', () => {
  test('[HRNSCH-BUS-U01] the id of a harness is open, in kebab-case; a runtime keeps the keys its harness declares', () => {
    expect(harnessIdSchema.safeParse('gemini-cli').success).toBe(true);
    expect(harnessIdSchema.safeParse('Gemini CLI').success).toBe(false);
    expect(runtimeSchema.parse(codex)).toStrictEqual(codex);
    expect(runtimeSchema.safeParse({ provider: 'codex' }).success).toBe(false);
  });

  test('[HRNSCH-BUS-U02] reads each choice as text (a switch as on or off), and stores it back in the shape of the runtime', () => {
    expect(settingOf(codex, settingIn(CODEX, 'sandbox'))).toBe('danger-full-access');
    expect(settingOf(codex, settingIn(CODEX, 'networkAccess'))).toBe('on');
    expect(settingOf({ ...codex, sandbox: 'nowhere' }, settingIn(CODEX, 'sandbox'))).toBe(
      'workspace-write',
    );
    expect(stored(settingIn(CODEX, 'networkAccess'), 'on')).toBe(true);
    expect(stored(settingIn(CODEX, 'sandbox'), 'nowhere')).toBe('workspace-write');
  });

  test('[HRNSCH-BUS-U03] reads the effort in the key of the harness, and in the common scale (below it, the lowest)', () => {
    expect(harnessEffortOf(CLAUDE, claude)).toBe('xhigh');
    expect(harnessEffortOf(CODEX, codex)).toBe('minimal');
    expect(harnessEffortOf(CODEX, { ...codex, reasoningEffort: 'huge' })).toBe('medium');
    expect(effortOf(CLAUDE, claude)).toBe('xhigh');
    expect(effortOf(CODEX, codex)).toBe('low');
  });

  test('[HRNSCH-BUS-U04] tells how free a runtime runs, and translates it to the other harness with the same freedom', () => {
    expect(autonomyOf(CLAUDE, claude)).toBe('edits');
    expect(autonomyOf(CODEX, codex)).toBe('full');
    expect(
      translate(CLAUDE, {
        model: 'claude-haiku-5-5',
        effort: 'low',
        autonomy: autonomyOf(CODEX, codex),
      }),
    ).toStrictEqual({
      provider: 'claude-code',
      model: 'claude-haiku-5-5',
      effort: 'low',
      permissionMode: 'bypassPermissions',
      allowedTools: [],
      disallowedTools: [],
    });
    expect(
      translate(CODEX, {
        model: 'gpt-6-luna',
        effort: 'max',
        autonomy: autonomyOf(CLAUDE, claude),
      }),
    ).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6-luna',
      reasoningEffort: 'max',
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
    });
  });

  test('[HRNSCH-BUS-U05] retune keeps the permissions and takes the model and an effort the harness accepts', () => {
    expect(retune(CLAUDE, claude, { model: 'claude-sonnet-5-5', effort: 'minimal' })).toStrictEqual(
      {
        ...claude,
        model: 'claude-sonnet-5-5',
        effort: 'medium',
      },
    );
  });

  test('[HRNSCH-BUS-U06] misfit says what a runtime has wrong for its harness, and nothing when it fits', () => {
    expect(misfit(CLAUDE, claude)).toBe(undefined);
    expect(misfit(CODEX, codex)).toBe(undefined);
    expect(misfit(CLAUDE, codex)).toBe('O runtime é do codex.');
    expect(misfit(CODEX, { ...codex, permissionMode: 'plan' })).toBe(
      'permissionMode não é uma escolha do Codex.',
    );
    expect(misfit(CLAUDE, { ...claude, effort: 'minimal' })).toBe(
      'O esforço (effort) do Claude Code é um de: low, medium, high, xhigh, max.',
    );
    expect(misfit(CODEX, { ...codex, networkAccess: 'yes' })).toBe(
      'networkAccess no Codex é true ou false.',
    );
    expect(misfit(CODEX, { ...codex, sandbox: 'nowhere' })).toBe(
      'sandbox no Codex é um de: read-only, workspace-write, danger-full-access.',
    );
  });

  test('[HRNSCH-BUS-U07] unfit looks for the harness of the runtime among the registered ones', () => {
    expect(unfit(ScriptedMock.harnesses, codex)).toBe(undefined);
    expect(unfit([CLAUDE], codex)).toBe('Nenhum harness registrado tem o id codex.');
    expect(unfit(ScriptedMock.harnesses, { ...codex, sandbox: 'nowhere' })).toBe(
      'sandbox no Codex é um de: read-only, workspace-write, danger-full-access.',
    );
  });

  test('[HRNSCH-BUS-U08] the choices of the composer take an effort and approvals of some registered harness', () => {
    const all = ScriptedMock.harnesses;
    expect(
      composerMisfit(all, {
        model: 'x',
        account: 'a',
        effort: 'minimal',
        permissionMode: 'plan',
        sandbox: 'read-only',
      }),
    ).toBe(undefined);
    expect(composerMisfit([CLAUDE], { effort: 'minimal' })).toBe(
      'O esforço minimal não é de nenhum harness registrado.',
    );
    expect(composerMisfit(all, { webSearch: 'live' })).toBe(
      'webSearch não é uma escolha de nenhum harness registrado.',
    );
    expect(composerMisfit(all, { approvalPolicy: 'always' })).toBe(
      'always não é uma opção de approvalPolicy.',
    );
  });
});
