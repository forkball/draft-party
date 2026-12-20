import { describe, expect, test } from "vitest";
import {
  DraftActionPayloadSchema,
  RoomDisplayPayloadSchema,
  RoomJoinPayloadSchema,
  RoomStartPayloadSchema,
} from "./socket.ts";

describe.each([
  { name: "RoomJoinPayloadSchema", schema: RoomJoinPayloadSchema },
  { name: "RoomDisplayPayloadSchema", schema: RoomDisplayPayloadSchema },
  { name: "RoomStartPayloadSchema", schema: RoomStartPayloadSchema },
])("$name", ({ schema }) => {
  test("normalizes the room code", () => {
    expect(schema.parse({ code: " k7mpq2 " })).toEqual({ code: "K7MPQ2" });
  });

  test.each([undefined, null, "K7MPQ2", {}, { code: "nope" }, { code: "K7MPQ2", extra: 1 }])(
    "rejects %j",
    (payload) => {
      expect(schema.safeParse(payload).success).toBe(false);
    },
  );
});

describe("DraftActionPayloadSchema", () => {
  test("normalizes the room code and keeps the amount", () => {
    expect(DraftActionPayloadSchema.parse({ code: " k7mpq2 ", amount: 3 })).toEqual({
      code: "K7MPQ2",
      amount: 3,
    });
  });

  test("accepts $0, which an opener may offer", () => {
    expect(DraftActionPayloadSchema.safeParse({ code: "K7MPQ2", amount: 0 }).success).toBe(true);
  });

  test.each([
    undefined,
    { amount: 3 },
    { code: "K7MPQ2" },
    { code: "K7MPQ2", amount: -1 },
    { code: "K7MPQ2", amount: 1.5 },
    { code: "K7MPQ2", amount: "3" },
    { code: "K7MPQ2", amount: Number.MAX_SAFE_INTEGER + 1 },
    { code: "K7MPQ2", amount: 3, playerId: "someone-else" },
  ])("rejects %j", (payload) => {
    expect(DraftActionPayloadSchema.safeParse(payload).success).toBe(false);
  });
});
