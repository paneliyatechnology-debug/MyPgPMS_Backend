/**
 * Migration: Create contact_messages table for Support & Portal Inquiries
 *
 * Stores inquiries submitted through the portal contact form:
 * - Full name
 * - Email address
 * - Subject
 * - Message
 * - Status (pending, in_progress, resolved, archived)
 * - Metadata (IP, User Agent)
 * - Administrative resolution info (resolved_at, resolved_by, reply_notes)
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  const hasTable = await knex.schema.hasTable('contact_messages');
  if (!hasTable) {
    await knex.schema.createTable('contact_messages', (table) => {
      table.increments('id').primary();

      table.string('name', 150).notNullable();
      table.string('email', 255).notNullable();
      table.string('subject', 255).notNullable();
      table.text('message', 'longtext').notNullable();

      table
        .enu('status', ['pending', 'in_progress', 'resolved', 'archived'], {
          useNative: true,
          enumName: 'contact_message_status_enum',
        })
        .defaultTo('pending')
        .notNullable();

      table.string('ip_address', 45).nullable();
      table.string('user_agent', 255).nullable();

      table.timestamp('resolved_at').nullable();
      table
        .integer('resolved_by')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
        .onUpdate('CASCADE');

      table.text('reply_notes').nullable();

      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.timestamp('deleted_at').nullable();

      // Indexes for fast searching & admin filtration
      table.index(['status', 'created_at'], 'idx_contact_status_created');
      table.index(['email'], 'idx_contact_email');
      table.index(['created_at'], 'idx_contact_created_at');
      table.index(['deleted_at'], 'idx_contact_deleted_at');
    });
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('contact_messages');
};
