import type { InvoiceData } from '../vision/vision.types'

export type AppendResult = {
  row: number
}

export const appendInvoiceRow = async (_data: InvoiceData): Promise<AppendResult> => {
  throw new Error('Sheets writer not yet implemented')
}