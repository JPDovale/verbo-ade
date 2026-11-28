/** O que diz onde fica a pasta do `docker` de um sandbox: a pasta dele e a guardada à parte, se há. */
interface Placed {
  readonly path: string;
  readonly sidecar?: string | undefined;
}

/**
 * A pasta do `docker` de um sandbox (os composes reescritos, o shim e os projetos que ele subiu): a
 * guardada no registro, quando o sandbox roda na pasta de quem chamou; senão, ao lado da cópia
 * (`<pasta>.docker`).
 */
export function sidecarOf(record: Placed): string {
  return record.sidecar ?? `${record.path}.docker`;
}
