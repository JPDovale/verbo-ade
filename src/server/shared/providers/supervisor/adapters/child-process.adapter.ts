import { spawn, spawnSync } from 'node:child_process';
import { isolatedEnv } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fill } from '../../../../../shared/kernel/template';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SupervisorProvider, type Supervised } from '../supervisor.provider';

/**
 * O que do ambiente do servidor não vai para a aplicação de um sandbox: as variáveis do próprio Verbo
 * e as credenciais dos provedores e do git (a aplicação recebe só o que a receita der).
 */
const BLOCKED = /^(?:VERBO_|ANTHROPIC_|CLAUDE|OPENAI_|CODEX_|GH_|GITHUB_|GIT_|ELECTRON_)/;

/** Quanto tempo o comando tem para sair sozinho depois de pedido, antes de ser forçado. */
const GRACE_MS = 10_000;

/** Manda o sinal ao grupo inteiro (o shell e tudo o que ele abriu); no Windows, à árvore. */
function signal(pid: number, force: boolean): void {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/T', ...(force ? ['/F'] : [])]);
    return;
  }
  try {
    process.kill(-pid, force ? 'SIGKILL' : 'SIGTERM');
  } catch {
    // O grupo já tinha saído.
  }
}

/**
 * Cada comando num shell filho do Node, sozinho no seu grupo de processos, com o ambiente do servidor
 * (sem o que é dele, `BLOCKED`) mais o que o comando recebe.
 */
export class ChildProcessAdapter extends SupervisorProvider {
  constructor(private readonly baseEnv: Readonly<Record<string, string | undefined>>) {
    super();
  }

  /**
   * O ambiente do comando: o do servidor (sem `BLOCKED`) e o dele, onde `${NOME}` vira o valor do
   * servidor (`PATH: /pasta:${PATH}` põe uma pasta à frente).
   */
  private envOf(own: Readonly<Record<string, string>>): Record<string, string> {
    const base = isolatedEnv(this.baseEnv, BLOCKED, {});
    const filled = Object.entries(own).map(([name, value]) => [name, fill(value, base)]);
    return { ...base, ...Object.fromEntries(filled) };
  }

  override spawn(
    script: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit?: number,
  ): Result<Supervised, AppError> {
    const child = spawn(script, {
      cwd,
      env: this.envOf(env),
      shell: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    // O erro de não conseguir rodar (uma pasta que sumiu) chega como evento: sem quem o ouça, ele
    // derrubaria o servidor.
    const exit = new Promise<number | null>((done) => {
      child.once('error', () => done(null));
      child.once('close', (code) => done(code));
    });
    const { pid } = child;
    if (pid === undefined)
      return fail({ code: 'spawn-failed', message: `Não deu para rodar: ${script}` });
    const listeners: ((text: string) => void)[] = [];
    const emit = (chunk: Buffer): void => {
      const text = chunk.toString();
      listeners.forEach((listener) => listener(text));
    };
    child.stdout.on('data', emit);
    child.stderr.on('data', emit);
    const stop = async (): Promise<void> => {
      signal(pid, false);
      const timer = setTimeout(() => signal(pid, true), GRACE_MS);
      await exit;
      clearTimeout(timer);
      // O shell saiu; o que ele deixou no grupo sai junto.
      signal(pid, true);
    };
    const expiry = { passed: false };
    if (limit !== undefined) {
      const deadline = setTimeout(() => {
        expiry.passed = true;
        void stop();
      }, limit * 1000);
      void exit.then(() => clearTimeout(deadline));
    }
    return ok({
      onOutput: (listener) => listeners.push(listener),
      expired: () => expiry.passed,
      stop,
      exit,
    });
  }
}
