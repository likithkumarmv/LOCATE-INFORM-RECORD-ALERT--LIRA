export class LiRAError extends Error {
  constructor(readonly status: number, readonly code: string, readonly retryable = status === 429 || status === 503) {
    super(code);
  }
}
export const deny = () => new LiRAError(403, "CAPABILITY_DENIED");
export const hidden = () => new LiRAError(404, "NOT_FOUND");
export const block = (code: string) => new LiRAError(422, code);
export const conflict = (code: string) => new LiRAError(409, code);

