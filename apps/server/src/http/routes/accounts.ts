import {
  CheckResetRequestSchema,
  ForgotPasswordRequestSchema,
  ResetPasswordRequestSchema,
  SignInRequestSchema,
  SignUpRequestSchema,
  UpdateMeRequestSchema,
  type AuthResponse,
  type HistoryResponse,
  type MeResponse,
} from "@draft/api";
import type { ErrorCode } from "@draft/api";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodType } from "zod";
import type { Account, SignedIn } from "../../accounts/service.ts";
import { identityFromRequest, requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { Result } from "../../shared/result.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

const accountView = ({ username, email, displayName, color, isAdmin }: Account) => ({
  username,
  email,
  displayName,
  color,
  isAdmin,
});

/** Who's calling, signing up, signing in, and forgotten passwords. */
export async function accountRoutes(
  app: FastifyInstance,
  { services, auth, rateLimit }: RouteDeps,
) {
  const { accounts, history, passwordResets, tokens } = services;

  const signedIn = (account: Account): AuthResponse => ({
    token: tokens.issueForAccount(account.playerId),
    me: { playerId: account.playerId, account: accountView(account) },
  });

  app.get<{ Reply: MeResponse }>("/api/me", { preHandler: auth }, async (request) => {
    const playerId = requirePlayer(request);
    // Only an account token sees the account: a guest token never touches the database.
    const account = request.signedIn ? await accounts.getAccount(playerId) : null;
    return { playerId, account: account && accountView(account) };
  });

  app.patch<{ Reply: MeResponse }>("/api/me", { preHandler: auth }, async (request, reply) => {
    const body = parse(UpdateMeRequestSchema, request.body);
    const playerId = requirePlayer(request);
    const account = request.signedIn ? await accounts.updateProfile(playerId, body) : null;
    if (!account) return sendError(reply, "not_signed_in");
    return { playerId, account: accountView(account) };
  });

  // Accounts only: a guest's rooms are already on the home page, on the one device they have.
  app.get<{ Reply: HistoryResponse }>(
    "/api/me/history",
    { preHandler: auth },
    async (request, reply) => {
      const playerId = requirePlayer(request);
      if (!request.signedIn) return sendError(reply, "not_signed_in");
      return history.getHistory(playerId);
    },
  );

  app.post<{ Reply: AuthResponse }>(
    "/api/auth/sign-up",
    {
      preHandler: [
        auth,
        rateLimit.all(rateLimit.perIp(10, "1 hour"), rateLimit.perPlayer(5, "1 hour")),
      ],
    },
    async (request, reply) => {
      const body = parse(SignUpRequestSchema, request.body);
      const result = await accounts.signUp(requirePlayer(request), body);
      return result.ok
        ? reply.code(201).send(signedIn(result.value))
        : sendError(reply, result.error);
    },
  );

  // No token needed: a new browser has only just got its guest token, if that.
  app.post(
    "/api/auth/sign-in",
    {
      preHandler: rateLimit.all(
        // Each attempt costs a scrypt hash, and guessing passwords should be slow.
        rateLimit.perIp(20, "15 minutes"),
        rateLimit.perLogin(10, "15 minutes"),
      ),
    },
    signInWith(SignInRequestSchema, (body, guest) => accounts.signIn(body, guest)),
  );

  // Always 202, whether or not a link was sent, so it doesn't tell anyone which addresses have accounts.
  app.post(
    "/api/auth/forgot-password",
    {
      preHandler: rateLimit.all(rateLimit.perIp(10, "1 hour"), rateLimit.perLogin(5, "1 hour")),
    },
    async (request, reply) => {
      const { login } = parse(ForgotPasswordRequestSchema, request.body);
      // Not awaited: a reply that waited would take longer for a real account than a made-up one.
      void passwordResets.request(login, request.log);
      return reply.code(202).send();
    },
  );

  // Tokens go in bodies, never URLs, so they stay out of the request log.
  app.post(
    "/api/auth/reset-password/check",
    { preHandler: rateLimit.all(rateLimit.perIp(30, "15 minutes")) },
    async (request, reply) => {
      const { token } = parse(CheckResetRequestSchema, request.body);
      return (await passwordResets.isUsable(token))
        ? reply.code(204).send()
        : sendError(reply, "reset_link_expired");
    },
  );

  app.post(
    "/api/auth/reset-password",
    // Each attempt costs a scrypt hash.
    { preHandler: rateLimit.all(rateLimit.perIp(10, "15 minutes")) },
    signInWith(ResetPasswordRequestSchema, (body, guest) => accounts.resetPassword(body, guest)),
  );

  /**
   * A route that signs in by `signIn`: a guest token that comes along brings
   * its finished rooms, and a bad one is ignored rather than a 401, which would
   * swap the browser's guest.
   */
  function signInWith<Body>(
    schema: ZodType<Body>,
    signIn: (body: Body, guest: string | null) => Promise<Result<SignedIn, ErrorCode>>,
  ) {
    return async (
      request: FastifyRequest,
      reply: FastifyReply,
    ): Promise<AuthResponse | FastifyReply> => {
      const body = parse(schema, request.body);
      const identity = identityFromRequest(request, tokens);
      const guest = identity && !identity.signedIn ? identity.playerId : null;
      const result = await signIn(body, guest);
      if (!result.ok) return sendError(reply, result.error);
      const { guestRoomsError, ...account } = result.value;
      if (guestRoomsError === undefined) return signedIn(account);
      // Both IDs, so the rooms can be moved by hand until retrying is built (#127).
      request.log.error(
        { err: guestRoomsError, guestPlayerId: guest, playerId: account.playerId },
        "moving a guest's rooms on sign-in failed",
      );
      return { ...signedIn(account), guestRoomsMoved: false };
    };
  }
}
