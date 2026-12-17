import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FixedMock as Clock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as Processes } from '../../../shared/providers/processes/mocks/scripted.mock';
import { RunService } from './run.service';

const STEP = { command: '/tmp/pacote/install.sh', args: ['--stage'], env: { HOME: '/home/ana' } };

describe('RunService', () => {
  test('[RUN2-BUS-U01] runs the program with its arguments and exact env, giving back what it wrote', async () => {
    const processes = new Processes({
      'install.sh': { code: 0, stdout: 'Instalado.', stderr: '' },
    });
    expect(await new RunService(processes, new Clock()).execute(STEP)).toStrictEqual(
      ok('Instalado.'),
    );
    expect(processes.started).toStrictEqual([STEP]);
  });

  test('[RUN2-BUS-U02] a program that exits with an error is the failed installation, with what it said (or its code)', async () => {
    const said = new Processes({
      'install.sh': { code: 1, stdout: 'parcial', stderr: '  cp: sem espaço\n' },
    });
    expect(await new RunService(said, new Clock()).execute(STEP)).toStrictEqual(
      fail({ code: 'install-failed', message: 'cp: sem espaço' }),
    );
    const quiet = new Processes({ 'install.sh': { code: 2, stdout: '', stderr: '' } });
    expect(await new RunService(quiet, new Clock()).execute(STEP)).toStrictEqual(
      fail({ code: 'install-failed', message: 'Saiu com 2.' }),
    );
    const stdout = new Processes({ 'install.sh': { code: 1, stdout: 'só aqui', stderr: '' } });
    expect(await new RunService(stdout, new Clock()).execute(STEP)).toStrictEqual(
      fail({ code: 'install-failed', message: 'só aqui' }),
    );
  });

  test('[RUN2-BUS-U03] a program that does not run is the failed installation', async () => {
    const processes = new Processes({
      'install.sh': { code: 'command-failed', message: 'install.sh não rodou: EACCES' },
    });
    expect(await new RunService(processes, new Clock()).execute(STEP)).toStrictEqual(
      fail({ code: 'install-failed', message: 'install.sh não rodou: EACCES' }),
    );
  });

  test('[RUN2-BUS-U04] a program past its deadline is stopped, and the installation failed', async () => {
    const processes = new Processes({ 'install.sh': 'hang' });
    const clock = new Clock();
    const running = new RunService(processes, clock).execute(STEP);
    await clock.elapse();
    expect(await running).toStrictEqual(
      fail({
        code: 'install-failed',
        message: '/tmp/pacote/install.sh passou de 5 min e foi parado.',
      }),
    );
    expect([processes.killed, clock.sleeps]).toStrictEqual([1, [300_000]]);
  });
});
