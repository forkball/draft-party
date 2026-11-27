import { loadResults } from "#lib/results/load.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, fetch }) => loadResults(fetch, params.code);
