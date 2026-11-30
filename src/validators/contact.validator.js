import { body, query } from 'express-validator';

/**
 * Validator for Public Contact Form Submission (Support Message)
 * Accepts either `name` or `full_name`, `email`, `subject`, and `message`
 */
export const createContactValidator = [
  body('name')
    .custom((val, { req }) => {
      const name = req.body.name || req.body.full_name;
      if (!name || String(name).trim().length === 0) {
        throw new Error('Full name is required');
      }
      if (String(name).trim().length < 2 || String(name).trim().length > 150) {
        throw new Error('Full name must be between 2 and 150 characters');
      }
      return true;
    }),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),

  body('subject')
    .trim()
    .notEmpty()
    .withMessage('Subject is required')
    .isLength({ min: 2, max: 255 })
    .withMessage('Subject must be between 2 and 255 characters'),

  body('message')
    .trim()
    .notEmpty()
    .withMessage('Message is required')
    .isLength({ min: 5, max: 5000 })
    .withMessage('Message must be between 5 and 5000 characters'),
];

/**
 * Validator for Updating Support Message Status (Admin / Super Admin)
 */
export const updateContactStatusValidator = [
  body('status')
    .trim()
    .notEmpty()
    .withMessage('Status is required')
    .isIn(['pending', 'in_progress', 'resolved', 'archived'])
    .withMessage('Status must be one of: pending, in_progress, resolved, archived'),

  body('reply_notes')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Reply notes must not exceed 2000 characters'),
];

/**
 * Validator for Listing Support Messages Query Filters
 */
export const getContactListValidator = [
  query('status')
    .optional({ checkFalsy: true })
    .trim()
    .isIn(['pending', 'in_progress', 'resolved', 'archived'])
    .withMessage('Invalid status filter'),

  query('page')
    .optional({ checkFalsy: true })
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),

  query('limit')
    .optional({ checkFalsy: true })
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
];

export default {
  createContactValidator,
  updateContactStatusValidator,
  getContactListValidator,
};
