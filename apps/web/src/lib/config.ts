import { z } from "zod";

/** An http(s) URL, without a trailing slash. */
export const apiUrlSchema = z
  .url({ protocol: /^https?$/, error: "must be an http(s) URL, like https://api.example.com" })
  .transform((url) => url.replace(/\/+$/, ""));
