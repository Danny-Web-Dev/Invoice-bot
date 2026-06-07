import { Bot, type Context } from 'grammy'
import type { ImageMimeType } from '../services/vision/vision.service'
import type { InvoiceData } from '../services/vision/vision.types'
import {
  extractionFailedMessage,
  invalidTypeMessage,
  processingMessage,
  sheetsFailedMessage,
  successMessage,
} from './messages'
import { logger } from '../logger'

const SUPPORTED_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
])

type ExtractFn = (params: { imageBuffer: Buffer; mimeType: ImageMimeType }) => Promise<InvoiceData>
type AppendFn = (invoice: InvoiceData) => Promise<unknown>

type CreateBotParams = {
  token: string
  extract: ExtractFn
  append: AppendFn
}

const downloadFile = async (token: string, ctx: Context, fileId: string): Promise<Buffer> => {
  const file = await ctx.api.getFile(fileId)
  if (!file.file_path) throw new Error(`File ${fileId} has no download path`)
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`)
  return Buffer.from(await res.arrayBuffer())
}

const processInvoice = async (
  ctx: Context,
  token: string,
  fileId: string,
  mimeType: ImageMimeType,
  extract: ExtractFn,
  append: AppendFn,
): Promise<void> => {
  await ctx.reply(processingMessage())

  const imageBuffer = await downloadFile(token, ctx, fileId)

  let invoiceData: InvoiceData
  try {
    invoiceData = await extract({ imageBuffer, mimeType })
  } catch (cause) {
    logger.error('Invoice extraction failed', { error: String(cause) })
    await ctx.reply(extractionFailedMessage())
    return
  }

  try {
    await append(invoiceData)
  } catch (cause) {
    logger.error('Failed to save invoice to sheets', { invoiceNumber: invoiceData.invoiceNumber, error: String(cause) })
    await ctx.reply(sheetsFailedMessage())
    return
  }

  await ctx.reply(successMessage(invoiceData))
}

export const createBot = ({ token, extract, append }: CreateBotParams): Bot => {
  const bot = new Bot(token)

  bot.on('message:photo', async (ctx) => {
    const photos = ctx.message.photo
    const photo = photos[photos.length - 1]
    await processInvoice(ctx, token, photo.file_id, 'image/jpeg', extract, append)
  })

  bot.on('message:document', async (ctx) => {
    const { file_id: fileId, mime_type: mimeType } = ctx.message.document
    if (!mimeType || !SUPPORTED_MIME_TYPES.has(mimeType)) {
      await ctx.reply(invalidTypeMessage())
      return
    }
    await processInvoice(ctx, token, fileId, mimeType as ImageMimeType, extract, append)
  })

  const origHandleUpdate = bot.handleUpdate.bind(bot)
  bot.handleUpdate = async (...args: Parameters<typeof origHandleUpdate>): Promise<void> => {
    await bot.init()
    return origHandleUpdate(...args)
  }

  return bot
}
