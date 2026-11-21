import type { PageLoad } from "./$types";

// Only an admin's token can load it, and only the browser has the token.
export const ssr = false;

export const load: PageLoad = ({ params }) => ({ id: params.id });
