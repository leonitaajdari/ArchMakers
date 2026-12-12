// The JSON format of Archie's request check (Claude structured outputs).
// Structured outputs can't limit array length, so the server keeps at most
// 5 problems itself (buildCheckResult in validators/requestCheck.js).

export const CHECK_FIELDS = [
  'file',
  'category',
  'scale',
  'deadline',
  'budget_range',
  'material_colour',
  'approximate_size',
  'delivery_method',
  'notes',
];

export const archieCheckSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'problems'],
  properties: {
    status: { type: 'string', enum: ['ok', 'needs_changes'] },
    problems: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field', 'message'],
        properties: {
          field: { type: 'string', enum: CHECK_FIELDS },
          message: { type: 'string' },
        },
      },
    },
  },
};
