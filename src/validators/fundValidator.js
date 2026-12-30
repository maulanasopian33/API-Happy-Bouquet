const { z } = require('zod');

const isDateOnly = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

const dateOnlySchema = z.string().refine(isDateOnly, 'Tanggal harus valid dengan format YYYY-MM-DD');
const positiveIntQuery = (defaultValue, maxValue) => z
  .string()
  .regex(/^\d+$/)
  .optional()
  .transform((value) => value === undefined ? defaultValue : Number(value))
  .pipe(z.number().int().min(1).max(maxValue));

const dateRangeRefinement = (value, ctx) => {
  if (value.from && value.to && value.from > value.to) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'Tanggal akhir harus sama atau setelah tanggal awal' });
  }
};

const positiveIntParamSchema = z.string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(2147483647));

const createManualTransactionSchema = z.object({
  fund_account_id: z.number().int().min(1).max(2147483647, 'ID kas tidak valid'),
  amount: z.number().finite().positive('Jumlah harus lebih dari 0').max(9999999999999.99),
  type: z.enum(['credit', 'debit']),
  description: z.string().trim().min(3, 'Deskripsi minimal 3 karakter').max(1000),
  transaction_date: dateOnlySchema.optional(),
  category: z.string().trim().min(1).max(100).optional(),
  payment_method: z.string().trim().min(1).max(50).optional(),
  reference_number: z.string().trim().min(1).max(100).optional(),
});

const updateManualTransactionSchema = z.object({
  amount: z.number().finite().positive('Jumlah harus lebih dari 0').max(9999999999999.99).optional(),
  type: z.enum(['credit', 'debit']).optional(),
  description: z.string().trim().min(3, 'Deskripsi minimal 3 karakter').max(1000).optional(),
  transaction_date: dateOnlySchema.optional(),
  category: z.string().trim().min(1).max(100).optional(),
  payment_method: z.string().trim().min(1).max(50).nullable().optional(),
  reference_number: z.string().trim().min(1).max(100).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, 'Minimal satu kolom perubahan wajib diisi');

const paginationQuerySchema = z.object({
  page: positiveIntQuery(1, 100000),
  limit: positiveIntQuery(20, 100),
});

const transactionListQuerySchema = paginationQuerySchema.extend({
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  fund_account_id: z.string().regex(/^[1-9]\d*$/).transform(Number)
    .pipe(z.number().int().min(1).max(2147483647)).optional(),
  type: z.enum(['credit', 'debit']).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  q: z.string().trim().min(1).max(100).optional(),
}).superRefine(dateRangeRefinement);

const cashFlowQuerySchema = z.object({
  from: dateOnlySchema,
  to: dateOnlySchema,
}).superRefine(dateRangeRefinement);

const productSalesQuerySchema = z.object({
  from: dateOnlySchema,
  to: dateOnlySchema,
  limit: positiveIntQuery(20, 100),
}).superRefine(dateRangeRefinement);

const deleteManualTransactionSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});

module.exports = {
  createManualTransactionSchema,
  updateManualTransactionSchema,
  paginationQuerySchema,
  transactionListQuerySchema,
  cashFlowQuerySchema,
  deleteManualTransactionSchema,
  positiveIntParamSchema,
  productSalesQuerySchema,
};
