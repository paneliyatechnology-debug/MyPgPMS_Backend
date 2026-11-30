import moment from 'moment';
import db from '../config/db.js';
import emailService from './email.service.js';
import { AppError } from '../utils/apiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';

/**
 * Service managing Contact Inquiries & Support Messages
 */
class ContactService {
  /**
   * Format single contact message for API output
   * @param {Object} row
   * @returns {Object}
   */
  formatMessage = (row) => {
    if (!row) return null;

    return {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      subject: row.subject,
      message: row.message,
      status: row.status,
      ip_address: row.ip_address || null,
      user_agent: row.user_agent || null,
      resolved_at: row.resolved_at ? moment(row.resolved_at).utcOffset('+05:30').format('YYYY-MM-DD HH:mm:ss') : null,
      resolved_by: row.resolved_by ? Number(row.resolved_by) : null,
      resolved_by_name: row.resolver_name || null,
      reply_notes: row.reply_notes || null,
      created_at: moment(row.created_at).utcOffset('+05:30').format('YYYY-MM-DD HH:mm:ss'),
      updated_at: moment(row.updated_at).utcOffset('+05:30').format('YYYY-MM-DD HH:mm:ss'),
    };
  };

  /**
   * Submit a new contact support message (Public API)
   * Stores the message in database and enqueues notification & confirmation emails
   *
   * @param {Object} payload
   * @param {string} [payload.name]
   * @param {string} [payload.full_name]
   * @param {string} payload.email
   * @param {string} payload.subject
   * @param {string} payload.message
   * @param {string} [payload.ip_address]
   * @param {string} [payload.user_agent]
   * @returns {Promise<Object>} Created contact message
   */
  create = async ({ name, full_name, email, subject, message, ip_address = null, user_agent = null }) => {
    const clean_name = String(name || full_name || '').trim();
    const clean_email = String(email || '').trim().toLowerCase();
    const clean_subject = String(subject || '').trim();
    const clean_message = String(message || '').trim();

    if (!clean_name) {
      throw new AppError('Full name is required', HTTP_STATUS.BAD_REQUEST);
    }
    if (!clean_email) {
      throw new AppError('Email address is required', HTTP_STATUS.BAD_REQUEST);
    }
    if (!clean_subject) {
      throw new AppError('Subject is required', HTTP_STATUS.BAD_REQUEST);
    }
    if (!clean_message) {
      throw new AppError('Message is required', HTTP_STATUS.BAD_REQUEST);
    }

    // Insert into contact_messages table
    const [insertedId] = await db('contact_messages').insert({
      name: clean_name,
      email: clean_email,
      subject: clean_subject,
      message: clean_message,
      status: 'pending',
      ip_address,
      user_agent,
      created_at: db.fn.now(),
      updated_at: db.fn.now(),
    });

    const createdRecord = await db('contact_messages').where({ id: insertedId }).first();

    // Enqueue transactional emails asynchronously with error boundaries
    try {
      // 1. Notify Support Team
      await emailService.sendContactSupportNotificationEmail({
        name: clean_name,
        email: clean_email,
        subject: clean_subject,
        message: clean_message,
        contactId: insertedId,
        createdAt: createdRecord?.created_at,
      });

      // 2. Send Auto-Acknowledgement to Submitter
      await emailService.sendContactUserAcknowledgementEmail({
        name: clean_name,
        email: clean_email,
        subject: clean_subject,
        message: clean_message,
        contactId: insertedId,
      });
    } catch (emailErr) {
      console.error('[ContactService] Email notification dispatch failed:', emailErr.message);
    }

    return this.formatMessage(createdRecord);
  };

  /**
   * Get paginated support inquiries with filters (Admin / Super Admin)
   *
   * @param {Object} query
   * @returns {Promise<{ messages: Array, pagination: Object }>}
   */
  findAll = async (query = {}) => {
    const current_page = Math.max(1, parseInt(query.page, 10) || 1);
    const per_page = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
    const offset = (current_page - 1) * per_page;

    const baseQuery = db('contact_messages')
      .whereNull('contact_messages.deleted_at');

    // Filter: Status
    if (query.status && ['pending', 'in_progress', 'resolved', 'archived'].includes(query.status)) {
      baseQuery.andWhere('contact_messages.status', query.status);
    }

    // Filter: Search across name, email, subject, message
    if (query.search && String(query.search).trim()) {
      const searchTerm = `%${String(query.search).trim()}%`;
      baseQuery.andWhere((builder) => {
        builder
          .where('contact_messages.name', 'like', searchTerm)
          .orWhere('contact_messages.email', 'like', searchTerm)
          .orWhere('contact_messages.subject', 'like', searchTerm)
          .orWhere('contact_messages.message', 'like', searchTerm);
      });
    }

    // Filter: Date range
    if (query.start_date) {
      baseQuery.andWhere('contact_messages.created_at', '>=', `${query.start_date} 00:00:00`);
    }
    if (query.end_date) {
      baseQuery.andWhere('contact_messages.created_at', '<=', `${query.end_date} 23:59:59`);
    }

    // Count total records matching filters
    const totalResult = await baseQuery.clone().count({ count: '*' }).first();
    const total = totalResult ? parseInt(totalResult.count, 10) : 0;
    const total_pages = Math.ceil(total / per_page) || 1;

    // Fetch paginated messages with resolver name
    const rows = await baseQuery
      .clone()
      .leftJoin('users as resolver', 'contact_messages.resolved_by', 'resolver.id')
      .select('contact_messages.*', 'resolver.name as resolver_name')
      .orderBy('contact_messages.created_at', 'desc')
      .limit(per_page)
      .offset(offset);

    const messages = rows.map((r) => this.formatMessage(r));

    return {
      messages,
      pagination: {
        page: current_page,
        limit: per_page,
        total_records: total,
        total_pages,
        has_next: current_page < total_pages,
        has_prev: current_page > 1,
      },
    };
  };

  /**
   * Get single message details by ID
   * @param {number|string} id
   * @returns {Promise<Object>}
   */
  findById = async (id) => {
    const row = await db('contact_messages')
      .leftJoin('users as resolver', 'contact_messages.resolved_by', 'resolver.id')
      .where('contact_messages.id', id)
      .whereNull('contact_messages.deleted_at')
      .select('contact_messages.*', 'resolver.name as resolver_name')
      .first();

    if (!row) {
      throw new AppError('Support message not found', HTTP_STATUS.NOT_FOUND);
    }

    return this.formatMessage(row);
  };

  /**
   * Update message status & administrative reply notes
   * @param {number|string} id
   * @param {Object} payload
   * @param {string} payload.status
   * @param {string} [payload.reply_notes]
   * @param {Object} adminUser
   * @returns {Promise<Object>}
   */
  updateStatus = async (id, { status, reply_notes }, adminUser) => {
    const existing = await this.findById(id);

    const updateData = {
      status,
      updated_at: db.fn.now(),
    };

    if (reply_notes !== undefined) {
      updateData.reply_notes = reply_notes ? String(reply_notes).trim() : null;
    }

    if (status === 'resolved' && existing.status !== 'resolved') {
      updateData.resolved_at = db.fn.now();
      updateData.resolved_by = adminUser?.id || null;
    } else if (status !== 'resolved') {
      updateData.resolved_at = null;
      updateData.resolved_by = null;
    }

    await db('contact_messages').where({ id }).update(updateData);

    return await this.findById(id);
  };

  /**
   * Soft delete a message
   * @param {number|string} id
   * @returns {Promise<boolean>}
   */
  delete = async (id) => {
    await this.findById(id);
    await db('contact_messages').where({ id }).update({
      deleted_at: db.fn.now(),
    });
    return true;
  };

  /**
   * Get overall KPIs for Support Messages
   * @returns {Promise<Object>}
   */
  getStats = async () => {
    const stats = await db('contact_messages')
      .whereNull('deleted_at')
      .select(
        db.raw('COUNT(*) as total'),
        db.raw("SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending"),
        db.raw("SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress"),
        db.raw("SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved"),
        db.raw("SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) as archived")
      )
      .first();

    return {
      total: Number(stats?.total) || 0,
      pending: Number(stats?.pending) || 0,
      in_progress: Number(stats?.in_progress) || 0,
      resolved: Number(stats?.resolved) || 0,
      archived: Number(stats?.archived) || 0,
    };
  };
}

export default new ContactService();
