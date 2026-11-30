// POST /api/close-reader/paddle-webhook — Paddle purchase/refund notifications.
// Environment (Netlify ▸ Site configuration ▸ Environment variables):
//   PADDLE_WEBHOOK_SECRET              the notification destination's secret key (Paddle dashboard)
//   PADDLE_API_KEY                     API key with read access to customers
//   PADDLE_ENV                         sandbox or production (default production)
//   CLOSE_READER_PADDLE_PRODUCT_ID     Close Reader's product id in Paddle (pro_…)
//   CLOSE_READER_LICENSE_PRIVATE_KEY, SMTP_USER, SMTP_TOKEN, LICENSE_EMAIL_REPLY_TO
//                                      as for the Buy Me a Coffee webhook
import { getStore } from '@netlify/blobs'

import { PADDLE_API, handlePaddleWebhook, smtpSender } from '../lib/close-reader.mjs'
import { loadPrivateKey } from '../lib/license.mjs'

export default async (req) => handlePaddleWebhook(req, {
  secret: process.env.PADDLE_WEBHOOK_SECRET,
  apiKey: process.env.PADDLE_API_KEY,
  apiBase: process.env.PADDLE_ENV === 'sandbox' ? PADDLE_API.sandbox : PADDLE_API.production,
  productId: process.env.CLOSE_READER_PADDLE_PRODUCT_ID,
  privateKey: loadPrivateKey(process.env.CLOSE_READER_LICENSE_PRIVATE_KEY),
  store: getStore('close-reader-licenses'),
  sendEmail: smtpSender({
    user: process.env.SMTP_USER,
    token: process.env.SMTP_TOKEN,
    replyTo: process.env.LICENSE_EMAIL_REPLY_TO,
  }),
})

export const config = { path: '/api/close-reader/paddle-webhook' }
