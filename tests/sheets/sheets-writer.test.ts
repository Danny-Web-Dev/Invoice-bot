import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { SheetsClients } from '../../src/sheets/sheets-client'
import { appendInvoiceRow } from '../../src/sheets/sheets-writer'
import type { InvoiceData } from '../../src/services/vision/vision.types'

const FOLDER_ID = 'test-folder-id'
const SHEET_ID = 'test-sheet-id'

const FULL_INVOICE: InvoiceData = {
  supplierName: 'Acme Corp',
  invoiceNumber: 'INV-001',
  date: '2024-01-15',
  dueDate: '2024-02-15',
  totalAmount: 1500.0,
  currency: 'USD',
  taxAmount: 150.0,
  lineItems: [{ description: 'Widget', quantity: 10, unitPrice: 135.0, totalPrice: 1350.0 }],
}

const MINIMAL_INVOICE: InvoiceData = {
  supplierName: 'Supplier Ltd',
  invoiceNumber: 'X-99',
  date: '2024-03-01',
  totalAmount: 200,
  currency: 'EUR',
}

const makeMockClients = (fileListResult: { data: { files?: { id: string }[] } }) => {
  const append = vi.fn().mockResolvedValue({ data: {} })
  const update = vi.fn().mockResolvedValue({ data: {} })
  const list = vi.fn().mockResolvedValue(fileListResult)
  const create = vi.fn().mockResolvedValue({ data: { id: SHEET_ID } })

  const clients: SheetsClients = {
    sheets: {
      spreadsheets: { values: { append, update } },
    } as unknown as SheetsClients['sheets'],
    drive: {
      files: { list, create },
    } as unknown as SheetsClients['drive'],
  }

  return { clients, append, update, list, create }
}

describe('appendInvoiceRow', () => {
  beforeEach(() => {
    vi.stubEnv('GOOGLE_DRIVE_FOLDER_ID', FOLDER_ID)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('appends a row to an existing spreadsheet without creating one', async () => {
    const { clients, append, create } = makeMockClients({
      data: { files: [{ id: SHEET_ID }] },
    })

    await appendInvoiceRow(clients, MINIMAL_INVOICE)

    expect(create).not.toHaveBeenCalled()
    expect(append).toHaveBeenCalledOnce()
    expect(append.mock.calls[0][0].spreadsheetId).toBe(SHEET_ID)
  })

  it('creates a spreadsheet with headers when none exists, then appends', async () => {
    const { clients, append, update, create } = makeMockClients({
      data: { files: [] },
    })

    await appendInvoiceRow(clients, MINIMAL_INVOICE)

    expect(create).toHaveBeenCalledOnce()
    expect(create.mock.calls[0][0].requestBody).toMatchObject({
      name: 'Invoices',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [FOLDER_ID],
    })
    expect(update).toHaveBeenCalledOnce()
    expect(append).toHaveBeenCalledOnce()
  })

  it('writes headers in the correct column order', async () => {
    const { clients, update } = makeMockClients({ data: { files: [] } })

    await appendInvoiceRow(clients, MINIMAL_INVOICE)

    const headers: string[] = update.mock.calls[0][0].requestBody.values[0]
    expect(headers).toEqual([
      'Supplier Name',
      'Invoice Number',
      'Date',
      'Due Date',
      'Total Amount',
      'Currency',
      'Tax Amount',
      'Line Items',
    ])
  })

  it('maps InvoiceData fields to row in schema column order', async () => {
    const { clients, append } = makeMockClients({
      data: { files: [{ id: SHEET_ID }] },
    })

    await appendInvoiceRow(clients, FULL_INVOICE)

    const row: (string | number)[] = append.mock.calls[0][0].requestBody.values[0]
    expect(row[0]).toBe('Acme Corp')         // supplierName
    expect(row[1]).toBe('INV-001')           // invoiceNumber
    expect(row[2]).toBe('2024-01-15')        // date
    expect(row[3]).toBe('2024-02-15')        // dueDate
    expect(row[4]).toBe(1500.0)              // totalAmount
    expect(row[5]).toBe('USD')               // currency
    expect(row[6]).toBe(150.0)              // taxAmount
    expect(row[7]).toBe(JSON.stringify(FULL_INVOICE.lineItems)) // lineItems
  })

  it('writes empty strings for missing optional fields', async () => {
    const { clients, append } = makeMockClients({
      data: { files: [{ id: SHEET_ID }] },
    })

    await appendInvoiceRow(clients, MINIMAL_INVOICE)

    const row: (string | number)[] = append.mock.calls[0][0].requestBody.values[0]
    expect(row[3]).toBe('')  // dueDate absent
    expect(row[6]).toBe('')  // taxAmount absent
    expect(row[7]).toBe('')  // lineItems absent
  })

  it('searches for the spreadsheet in the correct Drive folder', async () => {
    const { clients, list } = makeMockClients({
      data: { files: [{ id: SHEET_ID }] },
    })

    await appendInvoiceRow(clients, MINIMAL_INVOICE)

    const query: string = list.mock.calls[0][0].q
    expect(query).toContain(FOLDER_ID)
    expect(query).toContain('Invoices')
  })

  it('throws when GOOGLE_DRIVE_FOLDER_ID is not set', async () => {
    vi.unstubAllEnvs()
    const { clients } = makeMockClients({ data: { files: [] } })

    await expect(appendInvoiceRow(clients, MINIMAL_INVOICE)).rejects.toThrow()
  })

  it('throws when Drive returns no id for the created spreadsheet', async () => {
    const { clients } = makeMockClients({ data: { files: [] } })
    ;(clients.drive.files.create as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { id: null } })

    await expect(appendInvoiceRow(clients, MINIMAL_INVOICE)).rejects.toThrow(
      'Drive API returned no id',
    )
  })
})