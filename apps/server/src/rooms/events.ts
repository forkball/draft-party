import { EventEmitter } from "node:events";

/**
 * In-process notifications about rooms. The room service emits `roomChanged`
 * after a join, a leave, a settings change or the room's deletion is committed,
 * and the voting service after the owner changes or closes voting. The voting
 * service emits `votesChanged` after a ballot, an abstention or an owner's change
 * is committed. The room server listens, and pushes them to the rooms' sockets.
 */
export class RoomEvents extends EventEmitter<{
  roomChanged: [code: string];
  votesChanged: [code: string];
}> {}
