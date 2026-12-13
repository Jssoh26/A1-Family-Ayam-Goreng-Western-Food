/**
 * Public URL for a stored image path. Paths that start with "/" are files that
 * ship with the site (e.g. /brand/menu/...); anything else is a storage path
 * under "public/" served by the /media route.
 */
export const mediaSrc = (p: string) => (p.startsWith("/") ? p : `/media/${p}`);

/** True for images bundled with the site, which must never be deleted from storage. */
export const isBundledImage = (p: string) => p.startsWith("/");
