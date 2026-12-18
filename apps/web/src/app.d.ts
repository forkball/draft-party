// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  /** Whether this build has the draft fixtures page. Set in `vite.config.ts`. */
  const __DRAFT_FIXTURES__: boolean;
  /** The production site's origin, like `https://example.com`. Set in `vite.config.ts`. */
  const __SITE_ORIGIN__: string;

  namespace App {
    interface Error {
      /** For the error page's "For nerds" section. Set by the `handleError` hooks. */
      details?: import("#lib/diagnostics/details.ts").ErrorDetails;
    }
    interface Locals {
      /** The API call that failed while serving this request, for the error page and logs. */
      apiRequestId?: string;
    }
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
