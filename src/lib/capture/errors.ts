export type PageLoadErrorCode =
  | "invalid-url"
  | "blocked-address"
  | "timeout"
  | "unreachable"
  | "http-error"
  | "not-html";

/** A page could not be evaluated. `message` is safe to show to the person who entered the URL. */
export class PageLoadError extends Error {
  override readonly name = "PageLoadError";

  constructor(
    readonly code: PageLoadErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
