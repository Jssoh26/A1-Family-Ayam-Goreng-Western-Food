import { z } from "zod";

// Shape Claude must return when reading a receipt / sales document.
// Amounts are strings ("12.50") so no floating-point rounding can occur;
// they are re-validated with toCents() before anything is saved.
const amount = z.string().nullable().describe('Amount in SGD as a plain decimal string like "12.50", or null if not printed');

export const ExtractionSchema = z.object({
  document_type: z.enum(["sales_receipt", "sales_report", "supplier_invoice", "expense_receipt", "other"]),
  document_reference: z.string().nullable().describe("Receipt/invoice/report number exactly as printed, or null"),
  transaction_date: z.string().nullable().describe("YYYY-MM-DD, or null if not printed"),
  transaction_time: z.string().nullable().describe("HH:MM 24-hour, or null"),
  outlet_hint: z.string().nullable().describe("Stall/outlet/address text printed on the document, or null"),
  supplier_name: z.string().nullable().describe("Supplier/vendor name for purchase documents, else null"),
  payment_method: z.enum(["cash", "paynow", "nets", "card", "cdc", "delivery", "other", "unknown"]),
  currency: z.string().nullable(),
  line_items: z.array(
    z.object({
      description: z.string(),
      quantity: z.string().nullable().describe('Quantity as a decimal string, e.g. "2"'),
      unit_price: amount,
      line_total: amount,
      unit_cost: amount.describe("Only if a cost price is explicitly printed (rare); never estimate"),
      confidence: z.number().describe("0 to 1: how legible/certain this line is"),
    }),
  ),
  subtotal: amount,
  discount_total: amount,
  tax_total: amount,
  tax_label: z.string().nullable().describe('e.g. "GST 9%" if printed, else null'),
  total_amount: amount,
  notes: z.string().nullable().describe("Anything relevant a reviewer should know, e.g. handwritten corrections"),
  field_confidence: z.object({
    document_type: z.number(),
    transaction_date: z.number(),
    total_amount: z.number(),
    line_items: z.number(),
  }),
  overall_confidence: z.number().describe("0 to 1"),
  issues: z.array(z.string()).describe("Problems found: illegible areas, totals that don't add up, missing fields"),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
