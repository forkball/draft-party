import { EventEmitter } from "node:events";

/**
 * In-process notifications about rooms. The room service emits `roomChanged`
 * after a join, a leave or a settings change is committed. The room server
 * will listen, and broadcast lobby updates.
 */
export class RoomEvents extends EventEmitter<{ roomChanged: [code: string] }> {}
