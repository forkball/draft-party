import type { Logger } from "./logger.ts";

/** An email to one person. */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

interface SendOptions {
  /** Resend drops a repeat of the same key, so a retry after a timeout can't deliver the email twice. */
  idempotencyKey?: string;
  /**
   * Where mail that isn't sent, for want of a key, is reported: outside
   * production in full, so the flow can be followed without Resend.
   */
  log: Pick<Logger, "info" | "error">;
}

export type SendMail = (message: MailMessage, options: SendOptions) => Promise<void>;

export interface MailOptions {
  /** Null sends nothing (see `log`). */
  apiKey: string | null;
  from: string | null;
  nodeEnv: "development" | "production" | "test";
  fetchFn?: typeof fetch;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

/** Sends through Resend (https://resend.com): one HTTP call, so no SDK. */
export function createMailer({ apiKey, from, nodeEnv, fetchFn = fetch }: MailOptions): SendMail {
  return async (message, { idempotencyKey, log }) => {
    if (!apiKey || !from) {
      // Never the body in production: it holds a live reset link, and the logs are read on Fly.
      if (nodeEnv === "production") {
        log.error({ subject: message.subject }, "not sent: RESEND_API_KEY isn't set");
      } else if (nodeEnv === "development") {
        log.info(
          { to: message.to },
          `not sent (no RESEND_API_KEY): ${message.subject}\n${message.text}`,
        );
      }
      return;
    }
    const response = await fetchFn(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        ...(idempotencyKey && { "idempotency-key": idempotencyKey }),
      },
      body: JSON.stringify({ ...message, from, to: [message.to] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // Resend's error names the problem ("domain is not verified") and holds nothing secret.
      const detail = await response.text().catch(() => "");
      throw new Error(`Resend answered ${response.status}: ${detail.slice(0, 300)}`);
    }
  };
}
