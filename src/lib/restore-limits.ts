// Shared by the restore form (browser) and the server.

/** Largest backup file a restore accepts. */
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024 * 1024;

/** The browser sends a backup in pieces of this size, so no single request is large
 *  (Node drops any request that takes over 5 minutes to arrive). */
export const CHUNK_BYTES = 8 * 1024 * 1024;
