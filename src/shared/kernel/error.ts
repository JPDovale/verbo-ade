/** Um erro que atravessa as camadas (e o IPC): um código estável e uma frase para pessoas. */
export interface AppError {
  readonly code: string;
  readonly message: string;
}
