import { describe, it, expect, vi } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import { APIConnectionError, InternalServerError } from '@anthropic-ai/sdk'
import { extractInvoiceData } from '../../../src/services/vision/vision.service'
import type { InvoiceData } from '../../../src/services/vision/vision.types'

const FAKE_INVOICE: InvoiceData = {
  supplierName: 'Acme Corp',
  invoiceNumber: 'INV-2024-001',
  date: '2024-01-15',
  dueDate: '2024-02-15',
  totalAmount: 1500.0,
  currency: 'USD',
  taxAmount: 150.0,
}

const makeAnthropicMock = (textResponse: string): Anthropic =>
  ({
    messages: {
      create: vi.fn().mockResolvedValue({
        content: [{ type: 'text', text: textResponse }],
      }),
    },
  }) as unknown as Anthropic

describe('extractInvoiceData', () => {
  it('parses a valid invoice response', async () => {
    const anthropic = makeAnthropicMock(JSON.stringify(FAKE_INVOICE))

    const result = await extractInvoiceData({
      imageBuffer: Buffer.from('fake-image-data'),
      mimeType: 'image/jpeg',
      anthropic,
    })

    expect(result).toEqual(FAKE_INVOICE)
  })

  it('sends the image as base64 with the correct mime type and model', async () => {
    const create = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(FAKE_INVOICE) }],
    })
    const anthropic = { messages: { create } } as unknown as Anthropic
    const imageBuffer = Buffer.from('image-bytes')

    await extractInvoiceData({ imageBuffer, mimeType: 'image/png', anthropic })

    const [params] = create.mock.calls[0] as [{ model: string; messages: { content: { type: string; source?: { type: string; media_type: string; data: string } }[] }[] }]
    expect(params.model).toBe('claude-opus-4-8')

    const imageBlock = params.messages[0].content.find(b => b.type === 'image')
    expect(imageBlock?.source?.type).toBe('base64')
    expect(imageBlock?.source?.media_type).toBe('image/png')
    expect(imageBlock?.source?.data).toBe(imageBuffer.toString('base64'))
  })

  it('throws when the response contains no text block', async () => {
    const anthropic = {
      messages: {
        create: vi.fn().mockResolvedValue({ content: [{ type: 'tool_use' }] }),
      },
    } as unknown as Anthropic

    await expect(
      extractInvoiceData({
        imageBuffer: Buffer.from('fake'),
        mimeType: 'image/jpeg',
        anthropic,
      })
    ).rejects.toThrow('No text response received')
  })

  it('throws when Claude returns invalid JSON', async () => {
    const anthropic = makeAnthropicMock('not valid json at all')

    await expect(
      extractInvoiceData({
        imageBuffer: Buffer.from('fake'),
        mimeType: 'image/jpeg',
        anthropic,
      })
    ).rejects.toThrow('Claude returned invalid JSON')
  })

  it('throws when the JSON does not match InvoiceSchema', async () => {
    const anthropic = makeAnthropicMock(JSON.stringify({ foo: 'bar' }))

    await expect(
      extractInvoiceData({
        imageBuffer: Buffer.from('fake'),
        mimeType: 'image/jpeg',
        anthropic,
      })
    ).rejects.toThrow()
  })

  it('retries on API connection errors and succeeds on the next attempt', async () => {
    const apiError = new APIConnectionError({ message: 'Network error' })
    const create = vi.fn()
      .mockRejectedValueOnce(apiError)
      .mockResolvedValueOnce({ content: [{ type: 'text', text: JSON.stringify(FAKE_INVOICE) }] })
    const anthropic = { messages: { create } } as unknown as Anthropic

    const result = await extractInvoiceData({ imageBuffer: Buffer.from('fake'), mimeType: 'image/jpeg', anthropic })

    expect(result).toEqual(FAKE_INVOICE)
    expect(create).toHaveBeenCalledTimes(2)
  })

  it('exhausts all retries and throws on persistent API errors', async () => {
    const apiError = new APIConnectionError({ message: 'Persistent network error' })
    const create = vi.fn().mockRejectedValue(apiError)
    const anthropic = { messages: { create } } as unknown as Anthropic

    await expect(
      extractInvoiceData({ imageBuffer: Buffer.from('fake'), mimeType: 'image/jpeg', anthropic })
    ).rejects.toThrow('Persistent network error')

    expect(create).toHaveBeenCalledTimes(3)
  })

  it('retries on 5xx server errors', async () => {
    const serverError = new InternalServerError(503, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, 'Service overloaded', undefined as never)
    const create = vi.fn()
      .mockRejectedValueOnce(serverError)
      .mockResolvedValueOnce({ content: [{ type: 'text', text: JSON.stringify(FAKE_INVOICE) }] })
    const anthropic = { messages: { create } } as unknown as Anthropic

    const result = await extractInvoiceData({ imageBuffer: Buffer.from('fake'), mimeType: 'image/jpeg', anthropic })

    expect(result).toEqual(FAKE_INVOICE)
    expect(create).toHaveBeenCalledTimes(2)
  })

  it('does not retry on JSON parse failures', async () => {
    const create = vi.fn().mockResolvedValue({ content: [{ type: 'text', text: 'not json' }] })
    const anthropic = { messages: { create } } as unknown as Anthropic

    await expect(
      extractInvoiceData({ imageBuffer: Buffer.from('fake'), mimeType: 'image/jpeg', anthropic })
    ).rejects.toThrow('Claude returned invalid JSON')

    expect(create).toHaveBeenCalledTimes(1)
  })

  it('accepts invoices without optional fields', async () => {
    const minimal: InvoiceData = {
      supplierName: 'Supplier Ltd',
      invoiceNumber: 'X-99',
      date: '2024-03-01',
      totalAmount: 200,
      currency: 'EUR',
    }
    const anthropic = makeAnthropicMock(JSON.stringify(minimal))

    const result = await extractInvoiceData({
      imageBuffer: Buffer.from('img'),
      mimeType: 'image/webp',
      anthropic,
    })

    expect(result.supplierName).toBe('Supplier Ltd')
    expect(result.dueDate).toBeUndefined()
    expect(result.taxAmount).toBeUndefined()
  })
})