import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DirectoriesProvider, type Listing, type Selection } from '../directories.provider';

/** Um disco de mentira: a pasta pessoal, o que cada pasta tem e quais são raiz de repositório. */
interface Disk {
  readonly home: string;
  /**
   * As pastas que existem, pelo caminho pedido, com tudo o que têm dentro, na ordem em que o disco
   * as daria (a seleção e o limite de quem pede são aplicados aqui); outra qualquer é `not-found`.
   */
  readonly listings: Readonly<Record<string, Omit<Listing, 'truncated'>>>;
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

  override list(path: string, selection: Selection): Promise<Result<Listing, AppError>> {
    const listing = this.disk.listings[path];
    if (!listing)
      return Promise.resolve(fail({ code: 'not-found', message: `${path} não existe.` }));
    const wanted = listing.folders.filter((folder) => selection.wanted(folder.name));
    return Promise.resolve(
      ok({
        ...listing,
        folders: wanted.slice(0, selection.limit),
        truncated: wanted.length > selection.limit,
      }),
    );
  }

  override repository(path: string): Promise<Result<boolean, AppError>> {
    this.checked.push(path);
    if (this.disk.failure) return Promise.resolve(fail(this.disk.failure));
    return Promise.resolve(ok((this.disk.repositories ?? []).includes(path)));
  }
}
