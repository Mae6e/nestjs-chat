import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the denormalized `unread_count` cache to conversation members.
 *
 * `last_seen_message_id` stays the source of truth. The counter is maintained
 * transactionally on message send / mark-as-read and is backfilled here from
 * the existing read cursor so badges are correct as soon as the migration runs.
 */
export class AddUnreadCountToConversationMember1784893345000 implements MigrationInterface {
  name = 'AddUnreadCountToConversationMember1784893345000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "chat"."conversation_members" ADD "unread_count" integer NOT NULL DEFAULT 0`,
    );

    // One-time backfill. Set-based (LEFT JOIN + GROUP BY) so every membership is
    // touched once and rows with no unread messages land on 0.
    await queryRunner.query(
      `UPDATE "chat"."conversation_members" cm
       SET "unread_count" = counts.cnt
       FROM (
         SELECT cm2."id" AS id, COUNT(m."id") AS cnt
         FROM "chat"."conversation_members" cm2
         LEFT JOIN "chat"."messages" m
           ON m."conversation_id" = cm2."conversation_id"
          AND m."deleted_at" IS NULL
          AND m."sender_id" <> cm2."id"
          AND (
            cm2."last_seen_message_id" IS NULL
            OR m."id" > cm2."last_seen_message_id"
          )
          AND NOT EXISTS (
            SELECT 1
            FROM "chat"."deleted_messages" dm
            WHERE dm."message_id" = m."id"
              AND dm."user_id" = cm2."user_id"
          )
         GROUP BY cm2."id"
       ) counts
       WHERE cm."id" = counts.id`,
    );

    await queryRunner.query(
      `ALTER TABLE "chat"."conversation_members" ADD CONSTRAINT "conversation_members_unread_count_check" CHECK ("unread_count" >= 0)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "chat"."conversation_members" DROP CONSTRAINT "conversation_members_unread_count_check"`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat"."conversation_members" DROP COLUMN "unread_count"`,
    );
  }
}
