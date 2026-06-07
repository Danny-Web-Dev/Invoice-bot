import { describe, it, expect } from 'vitest'
import {
  processingMessage,
  successMessage,
  invalidTypeMessage,
  extractionFailedMessage,
  sheetsFailedMessage,
} from '../../src/bot/messages'
import type { InvoiceData } from '../../src/services/vision/vision.types'

const INVOICE: InvoiceData = {
  supplierName: 'Acme Corp',
  invoiceNumber: 'INV-001',
  date: '2024-01-15',
  totalAmount: 1500,
  currency: 'USD',
}

describe('processingMessage', () => {
  it('returns a non-empty string', () => {
    expect(processingMessage()).toBeTypeOf('string')
    expect(processingMessage().length).toBeGreaterThan(0)
  })
})

describe('successMessage', () => {
  it('includes supplier name, invoice number, date, currency, and total', () => {
    const msg = successMessage(INVOICE)
    expect(msg).toContain('Acme Corp')
    expect(msg).toContain('INV-001')
    expect(msg).toContain('2024-01-15')
    expect(msg).toContain('USD')
    expect(msg).toContain('1500')
  })

  it('works when optional fields are absent', () => {
    const minimal: InvoiceData = {
      supplierName: 'Supplier Ltd',
      invoiceNumber: 'X-99',
      date: '2024-03-01',
      totalAmount: 200,
      currency: 'EUR',
    }
    expect(() => successMessage(minimal)).not.toThrow()
  })
})

describe('invalidTypeMessage', () => {
  it('returns a non-empty string', () => {
    expect(invalidTypeMessage()).toBeTypeOf('string')
    expect(invalidTypeMessage().length).toBeGreaterThan(0)
  })
})

describe('extractionFailedMessage', () => {
  it('returns a non-empty string', () => {
    expect(extractionFailedMessage()).toBeTypeOf('string')
    expect(extractionFailedMessage().length).toBeGreaterThan(0)
  })
})

describe('sheetsFailedMessage', () => {
  it('returns a non-empty string', () => {
    expect(sheetsFailedMessage()).toBeTypeOf('string')
    expect(sheetsFailedMessage().length).toBeGreaterThan(0)
  })
})
