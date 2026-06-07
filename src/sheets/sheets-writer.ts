import { z } from 'zod'
import type { SheetsClients } from './sheets-client'
import type { InvoiceData, LineItem } from '../services/vision/vision.types'

const SPREADSHEET_NAME = 'Invoices'

const COLUMNS = [
  'supplierName',
  'invoiceNumber',
  'date',
  'dueDate',
  'totalAmount',
  'currency',
  'taxAmount',
  'lineItems',
] as const satisfies ReadonlyArray<keyof InvoiceData>

const HEADERS = [
  'Supplier Name',
  'Invoice Number',
  'Date',
  'Due Date',
  'Total Amount',
  'Currency',
  'Tax Amount',
  'Line Items',
]

const EnvSchema = z.object({
  GOOGLE_DRIVE_FOLDER_ID: z.string().min(1),
})

const serializeField = (value: string | number | LineItem[] | undefined): string | number => {
  if (value === undefined) return ''
  if (Array.isArray(value)) return JSON.stringify(value)
  return value
}

const invoiceToRow = (invoice: InvoiceData): (string | number)[] =>
  COLUMNS.map(col => serializeField(invoice[col]))

const findSpreadsheet = async (
  { drive }: Pick<SheetsClients, 'drive'>,
  folderId: string,
): Promise<string | null> => {
  const response = await drive.files.list({
    q: `'${folderId}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and name = '${SPREADSHEET_NAME}' and trashed = false`,
    fields: 'files(id)',
  })
  return response.data.files?.[0]?.id ?? null
}

const createSpreadsheet = async (
  { sheets, drive }: SheetsClients,
  folderId: string,
): Promise<string> => {
  const file = await drive.files.create({
    requestBody: {
      name: SPREADSHEET_NAME,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [folderId],
    },
    fields: 'id',
  })

  const spreadsheetId = file.data.id
  if (!spreadsheetId) throw new Error('Drive API returned no id for created spreadsheet')

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: 'A1',
    valueInputOption: 'RAW',
    requestBody: { values: [HEADERS] },
  })

  return spreadsheetId
}

export const appendInvoiceRow = async (
  clients: SheetsClients,
  invoice: InvoiceData,
): Promise<void> => {
  const { GOOGLE_DRIVE_FOLDER_ID } = EnvSchema.parse(process.env)

  const existing = await findSpreadsheet(clients, GOOGLE_DRIVE_FOLDER_ID)
  const spreadsheetId = existing ?? await createSpreadsheet(clients, GOOGLE_DRIVE_FOLDER_ID)

  await clients.sheets.spreadsheets.values.append({
    spreadsheetId,
    range: 'A1',
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [invoiceToRow(invoice)] },
  })
}