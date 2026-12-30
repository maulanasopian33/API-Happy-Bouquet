const { z } = require('zod');

const isDateOnly = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};
const dateOnly = z.string().refine(isDateOnly, 'Tanggal harus valid dengan format YYYY-MM-DD');
const idParam = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(2147483647));
const yearParam = z.string().regex(/^\d{4}$/).transform(Number).pipe(z.number().int().min(2000).max(2200));
const treatments = [
  'needs_review',
  'income',
  'deductible_expense',
  'nondeductible_expense',
  'asset',
  'capital',
  'loan',
  'internal',
  'excluded',
];

const taxProfileSchema = z.object({
  taxpayer_type: z.enum(['individual', 'entity']),
  taxpayer_name: z.string().trim().max(200).nullable().optional(),
  tax_id: z.string().trim().max(50).nullable().optional(),
  accounting_basis: z.enum(['cash', 'accrual']),
  tax_regime: z.string().trim().max(100).nullable().optional(),
  is_pkp: z.boolean().nullable().optional(),
  fiscal_start_date: dateOnly,
  fiscal_end_date: dateOnly,
  consultant_notes: z.string().max(5000).nullable().optional(),
}).refine((value) => value.fiscal_start_date <= value.fiscal_end_date, {
  path: ['fiscal_end_date'],
  message: 'Tanggal akhir periode fiskal harus setelah tanggal awal',
});

const taxMappingSchema = z.object({
  operational_category: z.string().trim().min(1).max(100),
  tax_code: z.string().trim().max(100).nullable().optional(),
  tax_label: z.string().trim().min(1).max(150),
  tax_treatment: z.enum(treatments),
  notes: z.string().max(2000).nullable().optional(),
  is_active: z.boolean().optional(),
});

const transactionTaxReviewSchema = z.object({
  tax_mapping_id: z.number().int().positive().nullable().optional(),
  tax_code: z.string().trim().max(100).nullable().optional(),
  tax_label: z.string().trim().min(1).max(150),
  tax_treatment: z.enum(treatments),
  tax_review_note: z.string().trim().max(500).nullable().optional(),
});

const closePeriodSchema = z.object({
  period_start: dateOnly,
  period_end: dateOnly,
  close_note: z.string().trim().max(500).nullable().optional(),
}).refine((value) => value.period_start <= value.period_end, {
  path: ['period_end'],
  message: 'Tanggal akhir harus sama dengan atau setelah tanggal awal',
});

const reopenPeriodSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

const bankImportSchema = z.object({
  category: z.string().trim().min(1).max(100).default('lainnya'),
  payment_method: z.string().trim().max(50).optional(),
});

module.exports = {
  idParam,
  yearParam,
  taxProfileSchema,
  taxMappingSchema,
  transactionTaxReviewSchema,
  closePeriodSchema,
  reopenPeriodSchema,
  bankImportSchema,
};
