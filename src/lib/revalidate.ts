import "server-only";
import { revalidateTag } from "next/cache";
import { TAGS } from "./settings";

type TagKey = keyof typeof TAGS;

/** Immediately expire public cached data after an admin change. */
export function invalidate(...keys: TagKey[]) {
  for (const k of keys) revalidateTag(TAGS[k], { expire: 0 });
}
