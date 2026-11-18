import { describe, expect, test } from "vitest";
import { RoomJoinPayloadSchema, RoomStartPayloadSchema } from "./socket.ts";

describe.each([
  { name: "RoomJoinPayloadSchema", schema: RoomJoinPayloadSchema },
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
