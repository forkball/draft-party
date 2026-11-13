import { expect, test } from "vitest";
import { createOriginCheck } from "./origins.ts";

const isAllowedOrigin = createOriginCheck({
  allowedOrigins: ["https://draft-party-topaz.vercel.app", "http://localhost:5173"],
  allowedOriginPattern: /^https:\/\/draft-party-[a-z0-9-]+-forkballs-projects\.vercel\.app$/,
});

test.each([
  { origin: "https://draft-party-topaz.vercel.app", allowed: true },
  { origin: "http://localhost:5173", allowed: true },
  { origin: "https://draft-party-git-main-forkballs-projects.vercel.app", allowed: true },
  { origin: "https://draft-party-a1b2c3d4e-forkballs-projects.vercel.app", allowed: true },
  { origin: undefined, allowed: false },
  { origin: "", allowed: false },
  { origin: "http://localhost:5174", allowed: false },
  { origin: "https://localhost:5173", allowed: false },
  { origin: "http://draft-party-topaz.vercel.app", allowed: false },
  { origin: "https://evil.vercel.app", allowed: false },
  { origin: "https://draft-party-x-someoneelse.vercel.app", allowed: false },
  { origin: "https://draft-party-x-forkballs-projects.vercel.app.evil.com", allowed: false },
  {
    origin: "https://evil.com/https://draft-party-x-forkballs-projects.vercel.app",
    allowed: false,
  },
])("$origin is allowed: $allowed", ({ origin, allowed }) => {
  expect(isAllowedOrigin(origin)).toBe(allowed);
});
