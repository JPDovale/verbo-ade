import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { UpdateState } from '../../../../../shared/schemas/update.schema';
import { UpdatesProvider } from '../updates.provider';

/** O que o electron-updater avisa enquanto procura e baixa uma versão. */
export interface FeedEvents {
  checking(): void;
  available(version: string): void;
  /** Nada novo: a versão que roda é a última. */
  latest(): void;
  /** Quanto do download já veio, de 0 a 100. */
  progress(percent: number): void;
  downloaded(version: string): void;
  failed(message: string): void;
}

/** A parte do `autoUpdater` do electron-updater que o adapter usa (a montagem a liga ao pacote). */
export interface Feed {
  /** Liga os avisos; `installOnQuit` diz se a versão baixada é instalada quando o app fecha. */
  listen(events: FeedEvents, installOnQuit: boolean): void;
  /** Procura uma versão nova; achada, o download começa sozinho. */
  check(): Promise<unknown>;
  /** Fecha o app, instala a versão baixada (sem perguntar nada) e o abre de novo. */
  install(): void;
}

/**
 * Como a versão baixada entra, do jeito de cada instalação (a montagem diz qual): quando o app fecha
 * (o AppImage do Linux), quando a pessoa pede (o instalador do Windows), ou nunca (`null`: o app não
 * se atualiza sozinho).
 */
export type Swap = 'on-quit' | 'on-request' | null;

/** O app instalado: a versão, se é o empacotado e como uma versão nova entra nele. */
export interface Installation {
  readonly version: string;
  /** O app empacotado (em desenvolvimento não há o que atualizar). */
  readonly packaged: boolean;
  readonly swap: Swap;
}

/** Os estados em que não se procura de novo: sem atualização, ou com uma versão a caminho. */
const SETTLED: readonly UpdateState['status'][] = ['disabled', 'checking', 'downloading', 'ready'];

/** Uma procura que começa: o que se sabia da anterior (a versão, a falha) deixa de valer. */
const SEARCHING = { status: 'checking', version: null, progress: null, detail: null } as const;

/**
 * A atualização pelo electron-updater, que lê as versões publicadas (o `publish` do
 * `electron-builder.yml`). Só o instalador do Windows e o AppImage do Linux se atualizam sozinhos.
 * No Linux a versão baixada entra quando o app fecha: o servidor segue rodando do AppImage antigo
 * até a interface pedir o reinício dele. No Windows o instalador fecha tudo o que roda do
 * executável (o servidor também), então só instala quando a pessoa pede: aí o app volta e sobe o
 * servidor de novo, que retoma os turnos interrompidos.
 */
export class ElectronUpdaterAdapter extends UpdatesProvider {
  private known: UpdateState;
  private readonly listeners: (() => void)[] = [];

  constructor(
    private readonly feed: Feed,
    installation: Installation,
  ) {
    super();
    const { version, packaged, swap } = installation;
    const enabled = packaged && swap !== null;
    this.known = {
      status: enabled ? 'idle' : 'disabled',
      current: version,
      version: null,
      progress: null,
      detail: null,
    };
    if (enabled) this.feed.listen(this.events(), swap === 'on-quit');
  }

  private events(): FeedEvents {
    return {
      checking: () => this.move(SEARCHING),
      available: (version) => this.move({ status: 'downloading', version, progress: 0 }),
      latest: () => this.move({ status: 'idle', version: null, progress: null }),
      progress: (percent) =>
        this.move({
          status: 'downloading',
          progress: Math.min(100, Math.max(0, Math.round(percent))),
        }),
      downloaded: (version) => this.move({ status: 'ready', version, progress: null }),
      failed: (message) => this.move({ status: 'failed', progress: null, detail: message }),
    };
  }

  /** Uma versão já baixada continua pronta, venha o aviso que vier depois. */
  private move(change: Partial<UpdateState>): void {
    if (this.known.status === 'ready') return;
    this.known = { ...this.known, ...change };
    this.listeners.forEach((listener) => listener());
  }

  override watch(listener: () => void): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  override state(): Result<UpdateState, AppError> {
    return ok(this.known);
  }

  override async check(): Promise<Result<UpdateState, AppError>> {
    if (SETTLED.includes(this.known.status)) return ok(this.known);
    this.move(SEARCHING);
    try {
      await this.feed.check();
      // Uma procura que acaba sem aviso nenhum não achou nada.
      if (this.known.status === 'checking') this.move({ status: 'idle' });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.move({ status: 'failed', progress: null, detail });
    }
    return ok(this.known);
  }

  override install(): Result<boolean, AppError> {
    if (this.known.status !== 'ready')
      return fail({
        code: 'update-not-ready',
        message: 'Nenhuma atualização baixada para instalar.',
      });
    try {
      this.feed.install();
      return ok(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({ code: 'update-failed', message });
    }
  }
}
