import { spawn } from 'node:child_process';
import type { CommandOutput, RunningCommand } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessesProvider } from '../processes.provider';

/** Cada programa num processo filho do Node, com as saídas coletadas (e a entrada aberta no `start`). */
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

  override start(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Result<RunningCommand, AppError> {
    // Sem `stdio`: o padrão do Node já é um pipe para cada uma das três (a entrada fica aberta).
    const child = spawn(command, [...args], { env: { ...env } });
    const listeners: ((text: string) => void)[] = [];
    const output = { stdout: '', stderr: '' };
    const collect = (stream: 'stdout' | 'stderr') => (chunk: Buffer) => {
      const text = chunk.toString();
      output[stream] += text;
      listeners.forEach((listener) => listener(text));
    };
    child.stdout.on('data', collect('stdout'));
    child.stderr.on('data', collect('stderr'));
    child.stdin.on('error', () => {});
    const exit = new Promise<Result<CommandOutput, AppError>>((done) => {
      child.on('error', (error) => {
        done(fail({ code: 'command-failed', message: `${command} não rodou: ${error.message}` }));
      });
      child.on('close', (code) => {
        done(ok({ code: code ?? -1, ...output }));
      });
    });
    return ok({
      onOutput: (listener) => listeners.push(listener),
      write: (text) => child.stdin.write(text),
      kill: () => child.kill(),
      exit,
    });
  }
}
