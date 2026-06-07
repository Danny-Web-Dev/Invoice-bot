import Anthropic, { APIConnectionError, APIError } from '@anthropic-ai/sdk'
import { InvoiceSchema, type InvoiceData } from './vision.types'
import { withRetry } from '../../lib/retry'
import { logger } from '../../logger'

export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'

type ExtractParams = {
  imageBuffer: Buffer
  mimeType: ImageMimeType
  anthropic?: Anthropic
}

const SYSTEM_PROMPT = `Extract all invoice fields from this image and return a JSON object with these fields:
- supplierName (string): name of supplier or vendor
- invoiceNumber (string): invoice ID or reference number
- date (string): invoice date in YYYY-MM-DD format
- dueDate (string, optional): payment due date in YYYY-MM-DD format
- totalAmount (number): total amount due
- currency (string): ISO currency code e.g. USD, EUR, GBP
- taxAmount (number, optional): tax amount if shown separately
- lineItems (array, optional): each item with description, quantity, unitPrice, totalPrice

Respond with ONLY the JSON object, no other text or formatting.`

const isRetryableError = (error: unknown): boolean => {
  if (error instanceof APIConnectionError) return true
  if (error instanceof APIError) return error.status >= 500 || error.status === 429
  return false
}

export const extractInvoiceData = async ({
  imageBuffer,
  mimeType,
  anthropic = new Anthropic(),
}: ExtractParams): Promise<InvoiceData> => {
  logger.info('Extracting invoice data', { mimeType, bytes: imageBuffer.length })

  const response = await withRetry(
    () =>
      anthropic.messages.create({
        model: 'claude-opus-4-8',
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mimeType,
                  data: imageBuffer.toString('base64'),
                },
              },
              { type: 'text', text: 'Extract the invoice data from this image.' },
            ],
          },
        ],
      }),
    {
      maxRetries: 2,
      isRetryable: isRetryableError,
      onRetry: (error, attempt) =>
        logger.warn('Retrying Claude API call', { attempt, error: String(error) }),
    },
  )

  const textBlock = response.content.find(block => block.type === 'text')
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('No text response received from Claude vision API')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(textBlock.text)
  } catch (cause) {
    throw new Error('Claude returned invalid JSON', { cause })
  }

  const result = InvoiceSchema.parse(parsed)
  logger.info('Invoice data extracted', { invoiceNumber: result.invoiceNumber })
  return result
}