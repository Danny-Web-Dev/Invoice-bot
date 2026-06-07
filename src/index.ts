import 'dotenv/config'
import { Bot } from 'grammy'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { extractInvoiceData } from './services/vision/vision.service'
import { appendInvoiceRow } from './sheets/sheets-writer'
import { createSheetsClient } from './sheets/sheets-client'
import { logger } from './logger'

const EnvSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
})

const env = EnvSchema.parse(process.env)

const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })
const sheets = createSheetsClient()
const bot = new Bot(env.TELEGRAM_BOT_TOKEN)

bot.on('message:photo', async (ctx) => {
  const photos = ctx.message.photo
  const photo = photos[photos.length - 1]
  const chatId = ctx.chat.id

  logger.info('Received invoice photo', { chatId, fileId: photo.file_id })
  await ctx.reply('Processing your invoice...')

  try {
    const file = await ctx.api.getFile(photo.file_id)
    if (!file.file_path) throw new Error('Telegram returned no file path')

    const fileUrl = `https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${file.file_path}`
    const res = await fetch(fileUrl)
    const imageBuffer = Buffer.from(await res.arrayBuffer())

    const invoice = await extractInvoiceData({ imageBuffer, mimeType: 'image/jpeg', anthropic })

    await appendInvoiceRow(sheets, invoice)

    logger.info('Invoice processed and saved', { chatId, invoiceNumber: invoice.invoiceNumber })

    await ctx.reply(
      `Invoice saved!\n\nSupplier: ${invoice.supplierName}\nInvoice #: ${invoice.invoiceNumber}\nDate: ${invoice.date}\nTotal: ${invoice.currency} ${invoice.totalAmount}`,
    )
  } catch (cause) {
    logger.error('Failed to process invoice', { chatId, error: String(cause) })
    await ctx.reply('Failed to process the invoice. Please try again.')
  }
})

bot.catch((err) => {
  logger.error('Unhandled bot error', { error: String(err) })
})

logger.info('Starting invoice bot')
bot.start()