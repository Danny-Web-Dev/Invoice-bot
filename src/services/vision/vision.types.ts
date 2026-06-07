import { z } from 'zod'

export const LineItemSchema = z.object({
  description: z.string(),
  quantity: z.number().optional(),
  unitPrice: z.number().optional(),
  totalPrice: z.number(),
})

export const InvoiceSchema = z.object({
  supplierName: z.string(),
  invoiceNumber: z.string(),
  date: z.string(),
  dueDate: z.string().optional(),
  totalAmount: z.number(),
  currency: z.string(),
  taxAmount: z.number().optional(),
  lineItems: z.array(LineItemSchema).optional(),
})

export type InvoiceData = z.infer<typeof InvoiceSchema>
export type LineItem = z.infer<typeof LineItemSchema>