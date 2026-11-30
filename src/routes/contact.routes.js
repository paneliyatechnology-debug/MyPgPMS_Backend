import { Router } from 'express';
import contactController from '../controllers/contact.controller.js';
import {
  createContactValidator,
  updateContactStatusValidator,
  getContactListValidator,
} from '../validators/contact.validator.js';
import validate from '../middlewares/validate.middleware.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { ROLES } from '../constants/index.js';

const router = Router();

/**
 * @route   POST /api/v1/contact
 * @desc    Submit public support message / contact inquiry
 * @access  Public
 */
router.post('/', validate(createContactValidator), contactController.submitMessage);

/**
 * @route   GET /api/v1/contact/stats
 * @desc    Get contact messages KPI stats
 * @access  Private (Admin, Super Admin)
 */
router.get(
  '/stats',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  contactController.getMessageStats
);

/**
 * @route   GET /api/v1/contact
 * @desc    Get paginated support messages with filtering & search
 * @access  Private (Admin, Super Admin)
 */
router.get(
  '/',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validate(getContactListValidator),
  contactController.getMessages
);

/**
 * @route   GET /api/v1/contact/:id
 * @desc    Get single contact message details
 * @access  Private (Admin, Super Admin)
 */
router.get(
  '/:id',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  contactController.getMessageById
);

/**
 * @route   PATCH /api/v1/contact/:id/status
 * @desc    Update contact message resolution status & reply notes
 * @access  Private (Admin, Super Admin)
 */
router.patch(
  '/:id/status',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validate(updateContactStatusValidator),
  contactController.updateStatus
);

/**
 * @route   DELETE /api/v1/contact/:id
 * @desc    Soft delete contact message
 * @access  Private (Admin, Super Admin)
 */
router.delete(
  '/:id',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  contactController.deleteMessage
);

export default router;
