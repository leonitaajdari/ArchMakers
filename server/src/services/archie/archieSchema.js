// The JSON format every Archie reply must follow (Claude structured outputs).
// Field names and allowed values match quote_requests in
// server/src/db/migrations/001_initial_schema.sql.

const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });

export const archieSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['message', 'fields', 'missing_required', 'ready_to_send'],
  properties: {
    message: { type: 'string' },
    fields: {
      type: 'object',
      additionalProperties: false,
      required: [
        'category',
        'scale',
        'deadline',
        'budget_range',
        'material_colour',
        'approximate_size',
        'delivery_method',
        'notes',
      ],
      properties: {
        category: nullable({ type: 'string', enum: ['3d_printing', 'laser_cutting', 'model_studio'] }),
        scale: nullable({ type: 'integer' }),
        deadline: nullable({ type: 'string', format: 'date' }),
        budget_range: nullable({ type: 'string', enum: ['under_100', '100_250', '250_500', 'over_500'] }),
        material_colour: nullable({ type: 'string' }),
        approximate_size: nullable({ type: 'string' }),
        delivery_method: nullable({ type: 'string', enum: ['ship', 'pickup'] }),
        notes: nullable({ type: 'string' }),
      },
    },
    missing_required: {
      type: 'array',
      items: { type: 'string', enum: ['category', 'scale', 'deadline', 'budget_range'] },
    },
    ready_to_send: { type: 'boolean' },
  },
};
