import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DirectoriesProvider, type Listing } from '../directories.provider';

/** Um disco de mentira: a pasta pessoal, o que cada pasta tem e quais são raiz de repositório. */
interface Disk {
  readonly home: string;
  /** As pastas que existem, pelo caminho pedido; outra qualquer é `not-found`. */
  readonly listings: Readonly<Record<string, Listing>>;
  readonly repositories?: readonly string[];
  /** Com ele, a pasta pessoal e a conferência de repositório falham com este erro. */
  readonly failure?: AppError;
}

/** As pastas de um disco parado no que foi dado; anota cada pasta conferida como repositório. */
export class FixedMock extends DirectoriesProvider {
  readonly checked: string[] = [];

  constructor(private readonly disk: Disk) {
    super();
  }

  override personal(): Result<string, AppError> {
    return this.disk.failure ? fail(this.disk.failure) : ok(this.disk.home);
  }

  override list(path: string): Result<Listing, AppError> {
    const listing = this.disk.listings[path];
    return listing ? ok(listing) : fail({ code: 'not-found', message: `${path} não existe.` });
  }

  override repository(path: string): Result<boolean, AppError> {
    this.checked.push(path);
    if (this.disk.failure) return fail(this.disk.failure);
    return ok((this.disk.repositories ?? []).includes(path));
  }
}
