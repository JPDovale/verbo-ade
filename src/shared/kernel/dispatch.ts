import type { AppError } from './error';
import { fail, ok, type Result } from './result';
import { describeIssues as describe } from './issues';
import type { Handler } from './handler';
import type { Log } from './log';

/** O handler lançou em vez de devolver um `Result`: o erro vai para o registro, e quem chamou recebe `internal`. */
function crashed(
  handler: Handler,
  error: unknown,
  log: Log | undefined,
): Result<unknown, AppError> {
  const written = log?.write({
    level: 'error',
    scope: handler.contract.channel,
    message: 'O handler lançou uma exceção.',
    error,
  });
  const reference = written?.ok ? ` (registro ${written.value})` : '';
  return fail({
    code: 'internal',
    message: `Erro interno ao atender ${handler.contract.channel}${reference}.`,
  });
}

/**
 * Uma chamada do IPC: valida a entrada com o schema do contrato, chama o handler e confere a saída
 * contra o contrato. Nada chega ao handler sem passar pelo schema, e um handler que lança não derruba
 * quem chamou: o erro vai para o registro (`log`) e a chamada falha com `internal`.
 */
export async function dispatch(
  handler: Handler,
  raw: unknown,
  log?: Log,
): Promise<Result<unknown, AppError>> {
  const input = handler.contract.input.safeParse(raw);
  if (!input.success) return fail({ code: 'invalid-input', message: describe(input.error) });
  let result: Result<unknown, AppError>;
  try {
    result = await handler.handle(input.data);
  } catch (error) {
    return crashed(handler, error, log);
  }
  if (!result.ok) return result;
  const output = handler.contract.output.safeParse(result.value);
  if (!output.success) return fail({ code: 'invalid-output', message: describe(output.error) });
  return ok(output.data);
}
