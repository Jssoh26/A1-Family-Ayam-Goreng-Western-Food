import "server-only";
import { encrypt } from "./crypto";

/** Encrypted form-render timestamp used as a time-trap against bots (checked in the contact action). */
export function issueFormToken(): string {
  return encrypt(JSON.stringify({ t: Date.now() }));
}
