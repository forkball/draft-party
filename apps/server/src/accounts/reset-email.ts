import type { MailMessage } from "../shared/mail.ts";

/**
 * The reset email. Nothing in it needs escaping: a username is letters, digits
 * and `._-`, and the link is the web app's origin and a base64url token.
 */
export function resetEmail(to: string, username: string, link: string): MailMessage {
  const ask =
    "Someone asked to reset the password for your Draft Party account. To choose a new one, open this link:";
  const after =
    "It works once and expires in an hour. If you didn't ask for this, ignore this email: your password hasn't changed.";
  return {
    to,
    subject: "Reset your Draft Party password",
    text: [`Hi ${username},`, "", ask, "", link, "", after].join("\n"),
    html: [
      `<p>Hi ${username},</p>`,
      `<p>${ask}</p>`,
      `<p><a href="${link}">Choose a new password</a></p>`,
      `<p>${after}</p>`,
    ].join("\n"),
  };
}
