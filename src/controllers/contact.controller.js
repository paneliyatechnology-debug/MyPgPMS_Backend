import contactService from '../services/contact.service.js';
import auditService from '../services/audit.service.js';
import { success, successAction } from '../utils/apiResponse.js';
import { HTTP_STATUS, AUDIT_MODULES, AUDIT_ACTIONS } from '../constants/index.js';

/**
 * Controller for Contact Form & Support Inquiries Management
 */

/**
 * Submit a public contact message / portal support inquiry
 * (Matching the "Send a message" UI form)
 */
export const submitMessage = async (req, res, next) => {
  try {
    const { name, full_name, email, subject, message } = req.body;
    const ip_address = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || req.ip || null;
    const user_agent = req.headers['user-agent'] || null;

    const result = await contactService.create({
      name: name || full_name,
      email,
      subject,
      message,
      ip_address: typeof ip_address === 'string' ? ip_address.split(',')[0].trim() : null,
      user_agent,
    });

    // Optional non-blocking audit log if user is logged in
    if (req.user) {
      auditService.log({
        pg_id: req.user.pg_id || null,
        branch_id: req.user.branch_id || null,
        user_id: req.user.id,
        user_name: req.user.name,
        user_role: req.user.role,
        module: AUDIT_MODULES.CONTACT || 'CONTACT',
        action: AUDIT_ACTIONS.CREATE,
        entity_type: 'contact_message',
        entity_id: result.id,
        description: `Support inquiry submitted by ${result.name} (${result.email}): "${result.subject}"`,
        req,
      });
    }

    return success(
      res,
      'Your message has been sent successfully. We will follow up by email shortly.',
      result,
      HTTP_STATUS.CREATED
    );
  } catch (err) {
    next(err);
  }
};

/**
 * Get paginated contact messages list with filters (Admin / Super Admin)
 */
export const getMessages = async (req, res, next) => {
  try {
    const { messages, pagination } = await contactService.findAll(req.query);
    return success(res, 'Contact messages retrieved successfully', messages, HTTP_STATUS.OK, pagination);
  } catch (err) {
    next(err);
  }
};

/**
 * Get contact messages KPI statistics
 */
export const getMessageStats = async (req, res, next) => {
  try {
    const stats = await contactService.getStats();
    return success(res, 'Contact message statistics retrieved successfully', stats);
  } catch (err) {
    next(err);
  }
};

/**
 * Get single contact message details by ID
 */
export const getMessageById = async (req, res, next) => {
  try {
    const message = await contactService.findById(req.params.id);
    return success(res, 'Contact message details retrieved successfully', message);
  } catch (err) {
    next(err);
  }
};

/**
 * Update contact message status & reply notes
 */
export const updateStatus = async (req, res, next) => {
  try {
    const result = await contactService.updateStatus(req.params.id, req.body, req.user);

    auditService.log({
      pg_id: req.user.pg_id || null,
      branch_id: req.user.branch_id || null,
      user_id: req.user.id,
      user_name: req.user.name,
      user_role: req.user.role,
      module: AUDIT_MODULES.CONTACT || 'CONTACT',
      action: AUDIT_ACTIONS.STATUS_CHANGE,
      entity_type: 'contact_message',
      entity_id: result.id,
      description: `Support inquiry #${result.id} status updated to "${result.status}" by ${req.user.name}`,
      req,
    });

    return successAction(res, 'Contact message status updated successfully', result.id, HTTP_STATUS.OK, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Soft delete a contact message
 */
export const deleteMessage = async (req, res, next) => {
  try {
    await contactService.delete(req.params.id);

    auditService.log({
      pg_id: req.user.pg_id || null,
      branch_id: req.user.branch_id || null,
      user_id: req.user.id,
      user_name: req.user.name,
      user_role: req.user.role,
      module: AUDIT_MODULES.CONTACT || 'CONTACT',
      action: AUDIT_ACTIONS.DELETE,
      entity_type: 'contact_message',
      entity_id: req.params.id,
      description: `Support inquiry #${req.params.id} deleted by ${req.user.name}`,
      req,
    });

    return successAction(res, 'Contact message deleted successfully', req.params.id, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
};

export default {
  submitMessage,
  getMessages,
  getMessageStats,
  getMessageById,
  updateStatus,
  deleteMessage,
};
