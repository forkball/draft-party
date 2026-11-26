import {
  SignInRequestSchema,
  SignUpRequestSchema,
  UpdateMeRequestSchema,
  type AuthResponse,
  type HistoryResponse,
  type MeResponse,
} from "@draft/api";
import type { FastifyInstance, FastifyReply } from "fastify";
import { ACCOUNT_ERROR_MESSAGES, type Account, type AccountError } from "../../accounts/service.ts";
import { identityFromRequest, requirePlayer } from "../auth.ts";
import { sendError } from "../errors.ts";
import type { RouteDeps } from "../route-deps.ts";
import { parse } from "../validate.ts";

function sendAccountError(reply: FastifyReply, error: AccountError) {
  return sendError(reply, error, ACCOUNT_ERROR_MESSAGES[error]);
}

const accountView = ({ username, email, displayName, isAdmin }: Account) => ({
  username,
  email,
  displayName,
  isAdmin,
});

/** Who's calling, signing up and signing in. */
export async function accountRoutes(
  app: FastifyInstance,
  { services, auth, rateLimit }: RouteDeps,
) {
  const { accounts, history, tokens } = services;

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
    if (!body.ok) return sendError(reply, "validation_failed", body.message);
    const playerId = requirePlayer(request);
    const account = request.signedIn
      ? await accounts.setDisplayName(playerId, body.data.displayName)
      : null;
    if (!account) return sendAccountError(reply, "not_signed_in");
    return { playerId, account: accountView(account) };
  });

  // Accounts only: a guest's rooms are already on the home page, on the one device they have.
  app.get<{ Reply: HistoryResponse }>(
    "/api/me/history",
    { preHandler: auth },
    async (request, reply) => {
      const playerId = requirePlayer(request);
      if (!request.signedIn) return sendAccountError(reply, "not_signed_in");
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
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const result = await accounts.signUp(requirePlayer(request), body.data);
      return result.ok
        ? reply.code(201).send(signedIn(result.value))
        : sendAccountError(reply, result.error);
    },
  );

  // No token needed: a new browser has only just got its guest token, if that.
  // A guest token that comes along brings its finished rooms to the account. A
  // bad one is ignored rather than a 401, which would swap the browser's guest.
  app.post<{ Reply: AuthResponse }>(
    "/api/auth/sign-in",
    {
      preHandler: rateLimit.all(
        // Each attempt costs a scrypt hash, and guessing passwords should be slow.
        rateLimit.perIp(20, "15 minutes"),
        rateLimit.perLogin(10, "15 minutes"),
      ),
    },
    async (request, reply) => {
      const body = parse(SignInRequestSchema, request.body);
      if (!body.ok) return sendError(reply, "validation_failed", body.message);
      const identity = identityFromRequest(request, tokens);
      const guest = identity && !identity.signedIn ? identity.playerId : null;
      const result = await accounts.signIn(body.data, guest);
      if (!result.ok) return sendAccountError(reply, result.error);
      const { guestRoomsError, ...account } = result.value;
      if (guestRoomsError === undefined) return signedIn(account);
      // Both IDs, so the rooms can be moved by hand until retrying is built (#127).
      request.log.error(
        { err: guestRoomsError, guestPlayerId: guest, playerId: account.playerId },
        "moving a guest's rooms on sign-in failed",
      );
      return { ...signedIn(account), guestRoomsMoved: false };
    },
  );
}
