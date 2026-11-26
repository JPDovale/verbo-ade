import { spawn } from 'node:child_process';
import type { CommandOutput } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessesProvider } from '../processes.provider';

/** Cada programa num processo filho do Node, sem entrada e com as saídas coletadas. */
export class ChildProcessAdapter extends ProcessesProvider {
  override run(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Promise<Result<CommandOutput, AppError>> {
    return new Promise((done) => {
      const child = spawn(command, [...args], {
        env: { ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const output = { stdout: '', stderr: '' };
      child.stdout.on('data', (chunk: Buffer) => {
        output.stdout += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        output.stderr += chunk.toString();
      });
      child.on('error', (error) => {
        done(fail({ code: 'command-failed', message: `${command} não rodou: ${error.message}` }));
      });
      child.on('close', (code) => {
        done(ok({ code: code ?? -1, ...output }));
      });
    });
  }
}
