import { expect, test, vi } from "vitest";
import { apiError } from "../fixtures/api.ts";
import { codeMessage } from "../errors.ts";
import { Submission } from "./submission.svelte.ts";

test("is busy while the request is under way, and stays busy after it succeeds", async () => {
  const submission = new Submission();
  const onsent = vi.fn();
  let answer!: (value: string) => void;
  const done = submission.run(() => new Promise<string>((resolve) => (answer = resolve)), onsent);
  expect(submission.busy).toBe(true);
  answer("ok");
  await done;
  expect(onsent).toHaveBeenCalledWith("ok");
  expect(submission.busy).toBe(true);
  expect(submission.error).toBe("");
});

test("keeps the error's message and lets the form be sent again", async () => {
  const submission = new Submission();
  await submission.run(() => Promise.reject(apiError(409, "username_taken")), vi.fn());
  expect(submission.busy).toBe(false);
  expect(submission.error).toBe(codeMessage("username_taken"));
});
