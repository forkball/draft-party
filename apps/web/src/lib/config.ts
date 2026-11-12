import { z } from "zod";

/** An http(s) URL, without a trailing slash or a trailing dot on the hostname. */
export const apiUrlSchema = z
  .url({ protocol: /^https?$/, error: "must be an http(s) URL, like https://api.example.com" })
  .transform((value) => {
    const url = new URL(value);
    // "api.example.com." is valid DNS, but Node's fetch keeps the dot in the TLS
    // server name, and Fly's proxy drops those connections.
    url.hostname = url.hostname.replace(/\.$/, "");
    return url.href.replace(/\/+$/, "");
  });
