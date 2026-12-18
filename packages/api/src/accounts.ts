import { z } from "zod";
import { DisplayNameSchema, PlayerColorSchema, type PlayerColor } from "./rooms.ts";

export const EMAIL_MAX_LENGTH = 254;

/** An email address as typed: surrounding spaces and capitals don't matter. */
export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX_LENGTH, `must be at most ${EMAIL_MAX_LENGTH} characters`)
  .pipe(z.email("must be an email address"));

export const USERNAME_HINT = "3–16 characters: letters, numbers, and . _ - only";

/**
 * A whole username, as a pattern that reads the same as a regular expression and
 * in an input's `pattern` attribute, where the hyphen has to be escaped.
 */
export const USERNAME_PATTERN = "[A-Za-z0-9._\\-]{3,16}";

/** Shown as typed, unique ignoring case. No "@", so signing in can tell it from an email. */
export const UsernameSchema = z
  .string()
  .trim()
  .regex(new RegExp(`^${USERNAME_PATTERN}$`), `must be ${USERNAME_HINT}`);

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 200;

/** Taken as typed: spaces count. The upper bound only stops absurd inputs. */
export const PasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `must be at most ${PASSWORD_MAX_LENGTH} characters`);

/** A signed-in player's account, as they see it. */
export interface AccountView {
  username: string;
  email: string;
  /** Pre-fills the name when creating or joining a room. */
  displayName: string | null;
  /** The color to ask for when creating or joining a room. */
  color: PlayerColor | null;
  /** Can review players' submissions. */
  isAdmin: boolean;
}

export interface MeResponse {
  playerId: string;
  /** Null for a guest. */
  account: AccountView | null;
}

/** Signing up turns the calling guest into an account, keeping their player ID. */
export const SignUpRequestSchema = z.strictObject({
  username: UsernameSchema,
  email: EmailSchema,
  password: PasswordSchema,
});
export type SignUpRequest = z.input<typeof SignUpRequestSchema>;

/** `login` is a username or an email. */
export const SignInRequestSchema = z.strictObject({
  login: z.string().trim().min(1, "can't be empty").max(EMAIL_MAX_LENGTH),
  password: z.string().min(1, "can't be empty").max(PASSWORD_MAX_LENGTH),
});
export type SignInRequest = z.input<typeof SignInRequestSchema>;

/** Asks for a "Forgot your password?" link. `login` is a username or an email, as on sign-in. */
export const ForgotPasswordRequestSchema = z.strictObject({
  login: SignInRequestSchema.shape.login,
});
export type ForgotPasswordRequest = z.input<typeof ForgotPasswordRequestSchema>;

/** The token from a reset link. Its exact shape is the server's business: a wrong one is just expired. */
const ResetTokenSchema = z.string().min(1).max(100);

/** Whether a reset link can still be used, before asking for a new password. */
export const CheckResetRequestSchema = z.strictObject({ token: ResetTokenSchema });
export type CheckResetRequest = z.input<typeof CheckResetRequestSchema>;

/** Sets a new password with a reset link, and signs in. */
export const ResetPasswordRequestSchema = z.strictObject({
  token: ResetTokenSchema,
  password: PasswordSchema,
});
export type ResetPasswordRequest = z.input<typeof ResetPasswordRequestSchema>;

export interface AuthResponse {
  /** The account token, which replaces the browser's guest token. */
  token: string;
  me: MeResponse & { account: AccountView };
  /**
   * Signing in, or resetting a password: `false` when the browser's guest rooms couldn't be moved to
   * the account. The sign-in still worked, and the rooms stay with the guest.
   */
  guestRoomsMoved?: false;
}

/** Changes the fields given. `null` clears one. */
export const UpdateMeRequestSchema = z
  .strictObject({
    displayName: DisplayNameSchema.nullable().optional(),
    color: PlayerColorSchema.nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, "Change at least one thing");
export type UpdateMeRequest = z.input<typeof UpdateMeRequestSchema>;
