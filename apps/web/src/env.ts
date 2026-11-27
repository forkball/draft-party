import { defineEnvVars } from "@sveltejs/kit/env";
import { apiUrlSchema } from "#lib/api/url.ts";

// SvelteKit validates these when the app starts, and fails with an error naming
// the variable. Public variables can be imported from `$app/env/public`.
export const variables = defineEnvVars({
  PUBLIC_API_URL: {
    public: true,
    description: "The API's base URL, used by the browser and by server-side rendering.",
    schema: apiUrlSchema,
  },
});
