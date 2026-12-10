"use client";
import { useEffect } from "react";
import { track } from "./analytics";

export function ItemViewTracker({ menuItemId }: { menuItemId: string }) {
  useEffect(() => track("item_view", { menuItemId }), [menuItemId]);
  return null;
}
