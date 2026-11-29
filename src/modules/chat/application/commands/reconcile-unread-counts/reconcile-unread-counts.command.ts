/**
 * Recomputes every membership's `unread_count` from `last_seen_message_id`.
 *
 * The counter is maintained transactionally, so this is a safety net rather
 * than part of the normal flow. It is safe to run at any time (idempotent) and
 * only touches rows whose cached value differs from the source of truth.
 */
export class ReconcileUnreadCountsCommand {}
