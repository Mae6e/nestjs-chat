import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMessageSearchIndexes1784893346000 implements MigrationInterface {
  name = 'AddMessageSearchIndexes1784893346000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Trigram search support for `text ILIKE '%term%'`.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pg_trgm"`);

    // Partial GIN index: the search only reads non-deleted messages.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "messages_text_trgm_idx" ON "chat"."messages" USING GIN ("text" gin_trgm_ops) WHERE "deleted_at" IS NULL`,
    );

    // Keeps anchored pagination (`ORDER BY created_at DESC, id DESC`) cheap.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "messages_conversation_created_at_id_idx" ON "chat"."messages" ("conversation_id", "created_at" DESC, "id" DESC) WHERE "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "chat"."messages_conversation_created_at_id_idx"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "chat"."messages_text_trgm_idx"`,
    );
    // The pg_trgm extension is intentionally left installed because other
    // consumers may rely on it.
  }
}
