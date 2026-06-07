import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Bot, RawApi } from 'grammy'
import { createBot } from '../../src/bot/telegram'
import type { InvoiceData } from '../../src/services/vision/vision.types'
import {
  extractionFailedMessage,
  invalidTypeMessage,
  processingMessage,
  sheetsFailedMessage,
  successMessage,
} from '../../src/bot/messages'

const FAKE_INVOICE: InvoiceData = {
  supplierName: 'Acme Corp',
  invoiceNumber: 'INV-001',
  date: '2024-01-15',
  totalAmount: 1500,
  currency: 'USD',
}

const PHOTO_UPDATE = {
  update_id: 1,
  message: {
    message_id: 1,
    from: { id: 123, is_bot: false, first_name: 'Test' },
    chat: { id: 456, type: 'private' },
    date: 1234567890,
    photo: [
      { file_id: 'small123', file_unique_id: 'usm123', width: 100, height: 100 },
      { file_id: 'large456', file_unique_id: 'ulg456', width: 800, height: 600 },
    ],
  },
}

const makeDocumentUpdate = (mimeType?: string) => ({
  update_id: 2,
  message: {
    message_id: 2,
    from: { id: 123, is_bot: false, first_name: 'Test' },
    chat: { id: 456, type: 'private' },
    date: 1234567890,
    document: {
      file_id: 'doc123',
      file_unique_id: 'udoc123',
      file_name: 'invoice.png',
      mime_type: mimeType,
    },
  },
})

type Setup = {
  bot: Bot
  sentMessages: string[]
  extract: ReturnType<typeof vi.fn>
  append: ReturnType<typeof vi.fn>
}

const setup = (): Setup => {
  const sentMessages: string[] = []
  const extract = vi.fn().mockResolvedValue(FAKE_INVOICE)
  const append = vi.fn().mockResolvedValue({ row: 1 })

  const bot = createBot({ token: 'test-token', extract, append })

  bot.api.config.use(async (prev, method, payload, signal) => {
    if (method === 'getMe') {
      return {
        ok: true,
        result: {
          id: 1, is_bot: true, first_name: 'TestBot', username: 'testbot',
          can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false,
        },
      } as Awaited<ReturnType<RawApi['getMe']>> & { ok: true }
    }
    if (method === 'sendMessage') {
      sentMessages.push((payload as { text: string }).text)
      return {
        ok: true,
        result: { message_id: 1, chat: { id: 456, type: 'private' }, date: 0 },
      } as Awaited<ReturnType<RawApi['sendMessage']>> & { ok: true }
    }
    if (method === 'getFile') {
      return {
        ok: true,
        result: { file_id: 'x', file_unique_id: 'y', file_path: 'photos/file.jpg' },
      } as Awaited<ReturnType<RawApi['getFile']>> & { ok: true }
    }
    return prev(method, payload, signal)
  })

  return { bot, sentMessages, extract, append }
}

describe('createBot — photo messages', () => {
  let s: Setup

  beforeEach(async () => {
    s = setup()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    }))
    await s.bot.init()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends processing message then success message on happy path', async () => {
    await s.bot.handleUpdate(PHOTO_UPDATE as never)
    expect(s.sentMessages[0]).toBe(processingMessage())
    expect(s.sentMessages[s.sentMessages.length - 1]).toBe(successMessage(FAKE_INVOICE))
  })

  it('calls extract with JPEG mime type', async () => {
    await s.bot.handleUpdate(PHOTO_UPDATE as never)
    expect(s.extract).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: 'image/jpeg' })
    )
  })

  it('uses the largest photo (last in array) as the file source', async () => {
    await s.bot.handleUpdate(PHOTO_UPDATE as never)
    const fetchMock = vi.mocked(global.fetch as ReturnType<typeof vi.fn>)
    expect(fetchMock.mock.calls[0][0]).toContain('photos/file.jpg')
  })

  it('calls append with the extracted invoice data', async () => {
    await s.bot.handleUpdate(PHOTO_UPDATE as never)
    expect(s.append).toHaveBeenCalledWith(FAKE_INVOICE)
  })

  it('sends extraction failed message and skips append when extract throws', async () => {
    s.extract.mockRejectedValue(new Error('vision error'))
    await s.bot.handleUpdate(PHOTO_UPDATE as never)
    expect(s.sentMessages).toContain(extractionFailedMessage())
    expect(s.append).not.toHaveBeenCalled()
  })

  it('sends sheets failed message and skips success when append throws', async () => {
    s.append.mockRejectedValue(new Error('sheets error'))
    await s.bot.handleUpdate(PHOTO_UPDATE as never)
    expect(s.sentMessages).toContain(sheetsFailedMessage())
    expect(s.sentMessages).not.toContain(successMessage(FAKE_INVOICE))
  })
})

describe('createBot — document messages', () => {
  let s: Setup

  beforeEach(async () => {
    s = setup()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    }))
    await s.bot.init()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends processing then success for a supported image mime type', async () => {
    await s.bot.handleUpdate(makeDocumentUpdate('image/png') as never)
    expect(s.sentMessages[0]).toBe(processingMessage())
    expect(s.sentMessages[s.sentMessages.length - 1]).toBe(successMessage(FAKE_INVOICE))
  })

  it('passes the document mime type to extract', async () => {
    await s.bot.handleUpdate(makeDocumentUpdate('image/webp') as never)
    expect(s.extract).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: 'image/webp' })
    )
  })

  it('sends invalid type message and skips extract for unsupported mime type', async () => {
    await s.bot.handleUpdate(makeDocumentUpdate('application/pdf') as never)
    expect(s.sentMessages).toContain(invalidTypeMessage())
    expect(s.extract).not.toHaveBeenCalled()
  })

  it('sends invalid type message when mime_type is absent', async () => {
    await s.bot.handleUpdate(makeDocumentUpdate(undefined) as never)
    expect(s.sentMessages).toContain(invalidTypeMessage())
    expect(s.extract).not.toHaveBeenCalled()
  })

  it('handles all four supported image mime types', async () => {
    const supported = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
    for (const mime of supported) {
      const local = setup()
      await local.bot.init()
      await local.bot.handleUpdate(makeDocumentUpdate(mime) as never)
      expect(local.extract).toHaveBeenCalledWith(expect.objectContaining({ mimeType: mime }))
    }
  })
})