import { EventEmitter } from "node:events";

/**
 * In-process notifications about rooms. The room service emits `roomChanged`
 * after a join, a leave, a settings change or the room's deletion is committed.
 * The room server listens, and broadcasts lobby updates.
 */
export class RoomEvents extends EventEmitter<{ roomChanged: [code: string] }> {}
