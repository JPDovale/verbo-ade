import { hostContract } from '../../../../shared/contracts/host.contract';
import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { tolerate } from '../../../../shared/kernel/tolerant';
import { upgradeSchema, type Upgrade } from '../../../../shared/schemas/host.schema';
import {
  LOCAL_MACHINE,
  type MachineSync,
  type SyncState,
} from '../../../../shared/schemas/remote.schema';
import type {
  FleetProvider,
  MachineState,
  Release,
} from '../../../shared/providers/fleet/fleet.provider';
import type { TimerProvider } from '../../../shared/providers/timer/timer.provider';

/** Quanto esperar para pedir o reinício de novo a um servidor ocupado (com turno rodando). */
const BUSY_RETRY_MS = 60 * 1000;

/**
 * Por que alinhar uma remota: ela conectou (ou voltou), a pessoa pediu (o botão), ou o servidor
 * dela avisou como vai a sincronização (`data`, o `host:upgrading`).
 */
export type Alignment =
  | { readonly machine: string; readonly cause: 'restored' | 'asked' }
  | { readonly machine: string; readonly cause: 'upgrading'; readonly data: unknown };

/**
 * Até onde a sincronização desta sessão com uma remota foi: pedida (o servidor está preparando),
 * reiniciando (pronta, pedindo o reinício), reiniciada (ele aceitou), feita (chegou à versão da
 * interface) ou falhou (com o motivo). Cedendo é o reinício pedido para a versão de outra interface,
 * que o servidor deixou pronta antes: aceito ou sem resposta, a sincronização é esquecida, e a volta
 * da remota pede a versão desta interface do zero. Uma remota com uma já gastou a automática da sessão.
 */
type Course =
  | { readonly step: 'asked' | 'restarting' | 'yielding' | 'restarted' | 'done' }
  | { readonly step: 'failed'; readonly reason: string };

/** Como cada fase da sincronização no servidor aparece na lista de máquinas. */
const SHOWN: Readonly<Record<Upgrade['phase'], SyncState>> = {
  downloading: 'downloading',
  verifying: 'syncing',
  installing: 'syncing',
  ready: 'waiting',
  failed: 'failed',
};

/** A ordem das fases: a sincronização no servidor só anda para a frente. */
const ORDER: Readonly<Record<Upgrade['phase'], number>> = {
  downloading: 0,
  verifying: 1,
  installing: 2,
  ready: 3,
  failed: 4,
};

/** A fase já mostrada de uma remota, com como ela apareceu na lista de máquinas. */
interface Shown {
  readonly upgrade: Upgrade;
  readonly sync: MachineSync;
}

/**
 * A fase vem antes da mostrada (ou, baixando as duas, com menos bytes): uma resposta do
 * `host:upgrade` ou um aviso que chegou atrasado.
 */
function behind(upgrade: Upgrade, shown: Upgrade): boolean {
  const step = ORDER[upgrade.phase] - ORDER[shown.phase];
  if (step !== 0) return step < 0;
  return upgrade.phase === 'downloading' && (upgrade.received ?? 0) < (shown.received ?? 0);
}

/** O que a recusa do `host:upgrade` quer dizer: um servidor que não se sincroniza pela interface. */
const REFUSALS: Readonly<Record<string, { state: SyncState; reason: string | null }>> = {
  'unknown-channel': { state: 'manual', reason: null },
  'not-headless': { state: 'unavailable', reason: 'app' },
  'already-current': { state: 'current', reason: null },
};

/** Uma resposta de `host:restart` que diz que o servidor aceitou reiniciar. */
function accepted(value: unknown): boolean | null {
  if (typeof value !== 'object' || value === null || !('restarting' in value)) return null;
  return value.restarting === true;
}

/**
 * Mantém o servidor sem interface de cada remota na versão desta interface. Ela pede ao servidor de
 * lá (`host:upgrade`) que instale a versão dela e, pronta, pede o reinício (`host:restart`) até ele
 * aceitar, de minuto em minuto enquanto houver turno; o estado de cada remota fica na frota.
 *
 * - Na versão da interface, a remota está em dia, a qualquer momento (mesmo voltando sem ter
 *   passado pela espera do reinício: o servidor caiu depois de instalar e subiu já na nova).
 * - Uma interface de desenvolvimento não pede nada (`unavailable`, `development`).
 * - O pedido automático é um por remota a cada sessão do app: depois da sincronização, uma versão
 *   que diverge de novo (outra interface a trocou) vira `failed` (`contested`); o botão pede de novo.
 * - Voltar do reinício pedido ainda na versão antiga é `failed` (`install-failed`).
 * - Com a versão de outra interface já pronta lá (o servidor a devolve no lugar da pedida), a remota
 *   aparece esperando e o reinício é pedido do mesmo jeito; aceito, a sincronização é esquecida, e a
 *   volta (na versão pronta) pede a desta interface de novo. Outra versão que não está pronta é
 *   `failed` (`upgrade-busy`).
 * - A fase mostrada nunca volta: a resposta do `host:upgrade` ou o `host:upgrading` que chega depois de
 *   uma fase mais adiantada (a resposta atrasada) não muda nada. Cada pedido novo começa do zero.
 */
export class AlignService {
  private readonly courses = new Map<string, Course>();
  /** A fase mais adiantada já mostrada de cada remota, desde o último `host:upgrade` pedido. */
  private readonly furthest = new Map<string, Shown>();

  constructor(
    private readonly fleet: FleetProvider,
    private readonly timer: TimerProvider,
  ) {}

  execute(alignment: Alignment): Promise<Result<MachineSync | null, AppError>> {
    const found = this.find(alignment.machine);
    if (!found.ok) return Promise.resolve(found);
    const { machine, release } = found.value;
    if (alignment.cause === 'upgrading')
      return Promise.resolve(ok(this.follow(machine, release, alignment.data)));
    if (alignment.cause === 'asked') this.reopen(machine.id);
    const there = machine.server?.version;
    if (there === undefined) return Promise.resolve(ok(null));
    if (there === release.version) return Promise.resolve(this.arrived(machine.id, release));
    if (release.development)
      return Promise.resolve(this.mark(machine.id, release, 'unavailable', 'development'));
    const settled = this.settled(machine.id, release);
    return settled === null ? this.ask(machine.id, release) : Promise.resolve(settled);
  }

  /**
   * O pedido da pessoa: a sincronização desta sessão que acabou (feita, falha ou reiniciada) é
   * esquecida, e a remota é sincronizada de novo; a que ainda anda segue (o servidor a devolve).
   */
  private reopen(machine: string): void {
    const step = this.courses.get(machine)?.step;
    if (step !== 'asked' && step !== 'restarting' && step !== 'yielding')
      this.courses.delete(machine);
  }

  /** A remota na frota e a interface dona dela. */
  private find(machine: string): Result<{ machine: MachineState; release: Release }, AppError> {
    if (machine === LOCAL_MACHINE)
      return fail({ code: 'unavailable', message: 'O servidor desta máquina segue o app dela.' });
    const release = this.fleet.release();
    if (!release.ok) return release;
    const states = this.fleet.states();
    if (!states.ok) return states;
    const found = states.value.find((one) => one.id === machine);
    return found === undefined
      ? fail({ code: 'not-found', message: `A máquina ${machine} não está nesta interface.` })
      : ok({ machine: found, release: release.value });
  }

  /** O servidor de lá está na versão da interface: em dia (a sincronização da sessão, se houve, foi feita). */
  private arrived(machine: string, release: Release): Result<MachineSync, AppError> {
    if (this.courses.has(machine)) this.courses.set(machine, { step: 'done' });
    return this.mark(machine, release, 'current');
  }

  /**
   * Em outra versão, o que a sincronização desta sessão deixou: a falha dela, a disputa (ela chegou e
   * a versão mudou de novo) ou o reinício que voltou na versão antiga. `null` sem nenhuma, ou com uma
   * andando: é para pedir a versão ao servidor de lá (a que anda é a mesma, e ele a devolve).
   */
  private settled(machine: string, release: Release): Result<MachineSync, AppError> | null {
    const course = this.courses.get(machine);
    if (course === undefined) return null;
    switch (course.step) {
      case 'failed':
        return this.mark(machine, release, 'failed', course.reason);
      case 'done':
        return this.mark(machine, release, 'failed', 'contested');
      case 'restarted':
        return this.failed(machine, release, 'install-failed');
      default:
        return null;
    }
  }

  /** Pede ao servidor da remota a versão da interface, e mostra o que ele respondeu. */
  private async ask(machine: string, release: Release): Promise<Result<MachineSync, AppError>> {
    this.furthest.delete(machine);
    const asked = await this.fleet.call(machine, hostContract.upgrade.channel, {
      version: release.version,
    });
    if (!asked.ok) {
      const refusal = REFUSALS[asked.error.code];
      return refusal
        ? this.mark(machine, release, refusal.state, refusal.reason)
        : this.mark(machine, release, 'failed', asked.error.code);
    }
    const upgrade = tolerate(upgradeSchema, asked.value);
    if (!upgrade.success) return this.failed(machine, release, 'install-failed');
    if (upgrade.data.version !== release.version)
      return this.foreign(machine, release, upgrade.data);
    if (!this.courses.has(machine)) this.courses.set(machine, { step: 'asked' });
    const kept = this.kept(machine, upgrade.data);
    return kept === null ? this.show(machine, release, upgrade.data) : ok(kept);
  }

  /**
   * O servidor devolveu a sincronização de outra versão (a de outra interface): pronta, falta só o
   * reinício, e a remota espera por ele como numa da versão desta interface; senão, ela ainda anda.
   */
  private foreign(
    machine: string,
    release: Release,
    upgrade: Upgrade,
  ): Result<MachineSync, AppError> {
    if (upgrade.phase !== 'ready') return this.mark(machine, release, 'failed', 'upgrade-busy');
    const marked = this.mark(machine, release, 'waiting');
    this.restart(machine, 'yielding');
    return marked;
  }

  /** Um `host:upgrading` da remota: mostra a fase, se a versão é a da interface. */
  private follow(machine: MachineState, release: Release, data: unknown): MachineSync | null {
    const upgrade = tolerate(upgradeSchema, data);
    if (!upgrade.success || upgrade.data.version !== release.version) return null;
    if (this.kept(machine.id, upgrade.data) !== null) return null;
    const shown = this.show(machine.id, release, upgrade.data);
    return shown.ok ? shown.value : null;
  }

  /** Como a remota já aparece, quando a fase vem atrás da mostrada; `null`, quando ela anda. */
  private kept(machine: string, upgrade: Upgrade): MachineSync | null {
    const shown = this.furthest.get(machine);
    return shown !== undefined && behind(upgrade, shown.upgrade) ? shown.sync : null;
  }

  /** Mostra uma fase da sincronização e a guarda como a mais adiantada. */
  private show(machine: string, release: Release, upgrade: Upgrade): Result<MachineSync, AppError> {
    const marked = this.phase(machine, release, upgrade);
    if (marked.ok) this.furthest.set(machine, { upgrade, sync: marked.value });
    return marked;
  }

  /** Marca uma fase da sincronização; pronta, começa a pedir o reinício. */
  private phase(
    machine: string,
    release: Release,
    upgrade: Upgrade,
  ): Result<MachineSync, AppError> {
    if (upgrade.phase === 'failed')
      return this.failed(machine, release, upgrade.error?.code ?? 'install-failed');
    const marked = this.fleet.mark(machine, {
      state: SHOWN[upgrade.phase],
      version: release.version,
      received: upgrade.received,
      total: upgrade.total,
      reason: null,
    });
    if (upgrade.phase === 'ready') this.restart(machine);
    return marked;
  }

  /**
   * Pede o reinício até o servidor aceitar (uma vez por sincronização): `restarting` para a versão
   * desta interface, `yielding` para a de outra, já pronta lá.
   */
  private restart(machine: string, step: 'restarting' | 'yielding' = 'restarting'): void {
    const now = this.courses.get(machine)?.step;
    if (now === 'restarting' || now === 'yielding' || now === 'restarted') return;
    this.courses.set(machine, { step });
    background(
      () => this.restarting(machine, step),
      () => this.after(machine, step, false),
    );
  }

  private async restarting(machine: string, step: 'restarting' | 'yielding'): Promise<void> {
    for (;;) {
      const asked = await this.fleet.call(machine, hostContract.restart.channel, {});
      const answer = asked.ok ? accepted(asked.value) : null;
      if (answer !== false) return this.after(machine, step, answer === true);
      await this.timer.sleep(BUSY_RETRY_MS);
    }
  }

  /**
   * Depois do pedido de reinício, aceito ou sem resposta (a conexão caiu): a volta da remota decide.
   * Para a versão desta interface, reiniciada, ou de novo pedida (o pedido é refeito se ele não
   * reiniciou); para a de outra, esquecida: a volta pede a versão desta interface do zero.
   */
  private after(machine: string, step: 'restarting' | 'yielding', taken: boolean): void {
    if (step === 'yielding') this.courses.delete(machine);
    else this.courses.set(machine, { step: taken ? 'restarted' : 'asked' });
  }

  private failed(machine: string, release: Release, reason: string): Result<MachineSync, AppError> {
    this.courses.set(machine, { step: 'failed', reason });
    return this.mark(machine, release, 'failed', reason);
  }

  private mark(
    machine: string,
    release: Release,
    state: SyncState,
    reason: string | null = null,
  ): Result<MachineSync, AppError> {
    return this.fleet.mark(machine, {
      state,
      version: release.version,
      received: null,
      total: null,
      reason,
    });
  }
}
