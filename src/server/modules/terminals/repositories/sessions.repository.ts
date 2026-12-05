import { terminalsEvents } from '../../../../shared/contracts/terminals.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Terminal } from '../../../../shared/schemas/terminal.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { Shell } from '../../../shared/providers/terminal/terminal.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** O tanto de saída guardado por sessão: passou disso, o começo vai embora. */
const KEEP = 512 * 1024;

/** Um pedaço da saída: o texto, de onde continuar e se o shell já saiu. */
export interface Chunk {
  readonly data: string;
  readonly next: number;
  readonly exited: boolean;
  readonly code: number | null;
}

interface Session {
  readonly id: string;
  readonly sandbox: string;
  readonly number: number;
  readonly shell: Shell;
  /** O fim da saída e quantos caracteres vieram antes dele. */
  output: string;
  dropped: number;
  exited: boolean;
  code: number | null;
  readonly waiters: Set<() => void>;
}

function viewOf({ id, sandbox, number, exited }: Session): Terminal {
  return { id, sandbox, number, exited };
}

function wake(session: Session): void {
  const waiting = [...session.waiters];
  session.waiters.clear();
  waiting.forEach((resume) => resume());
}

/** A saída a partir de `from` (o que já foi embora não volta). */
function chunkOf(session: Session, from: number): Chunk {
  const end = session.dropped + session.output.length;
  const data = session.output.slice(Math.max(0, from - session.dropped));
  return { data, next: end, exited: session.exited, code: session.code };
}

/**
 * As sessões de terminal, só na memória (o shell não sobrevive ao servidor): o shell de cada uma, o
 * fim da saída e quem espera por mais.
 */
export class SessionsRepository {
  private readonly sessions = new Map<string, Session>();

  /** Com o transporte, cada saída (e o fim do shell) é avisada aos clientes (`terminals:wrote`). */
  constructor(
    private readonly clock: ClockProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /**
   * Guarda um shell aberto num sandbox, com um id e o próximo número livre dele. Sem conseguir o id,
   * o shell é derrubado.
   */
  add(sandbox: string, shell: Shell): Result<Terminal, AppError> {
    const token = this.clock.token();
    if (!token.ok) {
      shell.kill();
      return token;
    }
    const id = `term-${token.value}`;
    const taken = this.list(sandbox).map((terminal) => terminal.number);
    const session: Session = {
      id,
      sandbox,
      number: Math.max(0, ...taken) + 1,
      shell,
      output: '',
      dropped: 0,
      exited: false,
      code: null,
      waiters: new Set(),
    };
    this.sessions.set(id, session);
    shell.onData((data) => {
      const output = session.output + data;
      const extra = Math.max(0, output.length - KEEP);
      session.output = output.slice(extra);
      session.dropped += extra;
      this.wake(session);
    });
    const exited = (code: typeof session.code): void => {
      session.exited = true;
      session.code = code;
      this.wake(session);
    };
    void shell.exit.then(exited, () => exited(null));
    return ok(viewOf(session));
  }

  /** As sessões de um sandbox (sem dizer qual, todas), na ordem em que abriram. */
  list(sandbox?: string): Terminal[] {
    return [...this.sessions.values()]
      .filter((session) => sandbox === undefined || session.sandbox === sandbox)
      .map(viewOf);
  }

  shell(id: string): Shell | undefined {
    return this.sessions.get(id)?.shell;
  }

  /** O que há depois de `from`; sem nada (e o shell vivo), espera até `ms` por mais. */
  async read(id: string, from: number, ms: number): Promise<Chunk | undefined> {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    if (!session.exited && from >= session.dropped + session.output.length) {
      const { promise, resolve } = Promise.withResolvers<void>();
      session.waiters.add(resolve);
      await Promise.race([promise, this.clock.sleep(ms)]);
      session.waiters.delete(resolve);
    }
    return chunkOf(session, from);
  }

  /** Esquece a sessão e devolve o shell dela, para quem fecha derrubá-lo. */
  remove(id: string): Shell | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    this.sessions.delete(id);
    session.exited = true;
    this.wake(session);
    return session.shell;
  }

  /** Acorda quem espera a saída da sessão e avisa os clientes. */
  private wake(session: Session): void {
    wake(session);
    this.transport?.publish(terminalsEvents.wrote, { id: session.id }, session.id);
  }
}
