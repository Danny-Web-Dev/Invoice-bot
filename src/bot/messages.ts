import type { InvoiceData } from '../services/vision/vision.types'

export const processingMessage = () =>
  'Processing your invoice...'

export const successMessage = ({ supplierName, invoiceNumber, date, currency, totalAmount }: InvoiceData) =>
  `Invoice saved.\n\nSupplier: ${supplierName}\nInvoice #: ${invoiceNumber}\nDate: ${date}\nTotal: ${currency} ${totalAmount}`

export const invalidTypeMessage = () =>
  'Please send an image file (JPEG, PNG, GIF, or WebP). This file type is not supported.'

export const extractionFailedMessage = () =>
  'Could not read invoice data from this image. Please ensure the image is clear and try again.'

export const sheetsFailedMessage = () =>
  'Invoice data was extracted but could not be saved to the spreadsheet. Please try again.'