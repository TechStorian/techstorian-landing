// The two Close Reader endpoints, written against plain inputs so they can be tested
// without Netlify (see scripts/test-close-reader.mjs). netlify/functions/ wires them up.
import crypto from 'node:crypto'

import nodemailer from 'nodemailer'

import { createLicense, normalizeEmail, readLicense } from './license.mjs'

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' },
})

const ARCHES = new Set(['arm64', 'x86_64'])
// the release files, named as close-reader's packaging/ writes them
const DOWNLOADS = {
  macos: (version, arch) => ({ name: `Close-Reader-${version}-macOS-${arch}.dmg`, computer: `this Mac (${arch})` }),
  windows: (version, arch) => ({ name: `Close-Reader-${version}-Windows-${arch}-setup.exe`, computer: `Windows (${arch})` }),
  linux: (version, arch) => ({ name: `Close-Reader-${version}-Linux-${arch}.AppImage`, computer: `Linux (${arch})` }),
}

// ---------------------------------------------------------------- Buy Me a Coffee webhook

/**
 * Buy Me a Coffee calls this for every payment. For a purchase of the Close Reader shop
 * item it emails the buyer a license key; for a refund it withdraws the key.
 *
 * deps: { secret, privateKey, extraId, store, sendEmail, log }
 *   store      Netlify Blobs store (get / setJSON)
 *   sendEmail  async ({ to, name, key, order }) => void, throws on failure
 *
 * Buy Me a Coffee retries a failed delivery (non-2xx) several times, so: a 500 when the
 * email could not be sent (try again later), 200 for everything that is done or ignored.
 */
export async function handleWebhook(req, deps) {
  const { secret, extraId, log = console.log } = deps
  if (req.method !== 'POST') return json(405, { error: 'POST only' })

  const raw = await req.text()
  const given = Buffer.from(req.headers.get('x-signature-sha256') || '', 'utf8')
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(raw, 'utf8').digest('hex'), 'utf8')
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return json(401, { error: 'invalid signature' })
  }

  let event
  try {
    event = JSON.parse(raw)
  } catch {
    return json(400, { error: 'invalid JSON' })
  }
  const data = event.data || {}
  const extras = Array.isArray(data.extras) ? data.extras : []
  if (!extras.some((x) => String(x.id) === String(extraId))) {
    return json(200, { ignored: 'not a Close Reader purchase' })
  }
  const order = String(data.id)
  const email = normalizeEmail(data.supporter_email)
  const refunded = event.type === 'extra_purchase.refunded' || data.status === 'refunded'
    || String(data.refunded) === 'true'

  if (!event.live_mode) {        // "Send test" in the Buy Me a Coffee dashboard
    log(`test event ${event.type} for order ${order}; nothing stored or sent`)
    return json(200, { test: true, refunded })
  }

  if (refunded) return revokeLicense(order, { reason: 'refund', email }, deps)

  if (!['extra_purchase.created', 'extra_purchase.updated'].includes(event.type)) {
    return json(200, { ignored: event.type })
  }
  if (!email) {
    log(`order ${order}: no supporter_email in the payload, no license sent`)
    return json(200, { ignored: 'no email' })
  }

  return issueLicense({
    order, email, name: data.supporter_name || '', transaction: data.transaction_id || '', source: 'bmc',
  }, deps)
}

// ---------------------------------------------------------------- shared by both shops

/**
 * Creates the key for an order, stores the order and emails the key, once: a repeated
 * notification for an order whose email went out does nothing. A failed email answers 500,
 * so the shop retries the notification.
 */
async function issueLicense({ order, email, name, transaction, source }, deps) {
  const { privateKey, store, sendEmail, log = console.log } = deps
  const ordersKey = `orders/${order}`
  const existing = await store.get(ordersKey, { type: 'json' })
  if (existing?.emailed) return json(200, { already: order })

  const key = createLicense(privateKey, { email, order })
  const record = {
    email, order, key, name, transaction, source,
    created: existing?.created || new Date().toISOString(),
    emailed: false,
  }
  await store.setJSON(ordersKey, record)
  try {
    await sendEmail({ to: email, name, key, order })
  } catch (err) {
    log(`order ${order}: email to ${email} failed: ${err.message}`)
    return json(500, { error: 'email failed; will be retried' })
  }
  await store.setJSON(ordersKey, { ...record, emailed: true })
  log(`order ${order}: license emailed to ${email}`)
  return json(200, { sent: order })
}

/** Withdraws an order's key: the download server refuses it from now on. */
async function revokeLicense(order, { reason, email = '' }, deps) {
  const { store, log = console.log } = deps
  await store.setJSON(`revoked/${order}`, { at: new Date().toISOString(), reason, email })
  log(`order ${order}: ${reason}, license withdrawn`)
  return json(200, { revoked: order })
}

// ---------------------------------------------------------------- Paddle webhook

export const PADDLE_API = {
  sandbox: 'https://sandbox-api.paddle.com',
  production: 'https://api.paddle.com',
}
// how old a signed notification may be (seconds); Paddle signs every delivery afresh
const PADDLE_SIGNATURE_TOLERANCE = 5 * 60

/**
 * Paddle's Paddle-Signature header is "ts=<unix time>;h1=<hex>", where h1 is the HMAC-SHA256
 * of "<ts>:<raw body>" with the notification destination's secret key. While a secret is
 * being rotated the header carries one h1 for each secret.
 */
export function verifyPaddleSignature(header, raw, secret, nowMs = Date.now()) {
  if (!header || !secret) return false
  const fields = String(header).split(';').map((part) => part.trim().split('='))
  const ts = fields.find(([k]) => k === 'ts')?.[1] || ''
  const given = fields.filter(([k, v]) => k === 'h1' && v).map(([, v]) => v)
  if (!/^\d+$/.test(ts) || !given.length) return false
  if (Math.abs(nowMs / 1000 - Number(ts)) > PADDLE_SIGNATURE_TOLERANCE) return false
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(`${ts}:${raw}`, 'utf8').digest('hex'))
  return given.some((h) => {
    const b = Buffer.from(h)
    return b.length === expected.length && crypto.timingSafeEqual(b, expected)
  })
}

/** The customer behind a transaction (Paddle's notifications carry only the customer id). */
async function paddleCustomer(id, { apiKey, apiBase, fetch }) {
  if (!/^ctm_[a-z0-9]+$/i.test(id)) throw new Error(`unexpected customer id ${JSON.stringify(id)}`)
  const res = await fetch(`${apiBase}/customers/${id}`, {
    headers: { authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(2500),
  })
  if (!res.ok) throw new Error(`the Paddle API answered ${res.status}`)
  return (await res.json()).data || {}
}

/**
 * Paddle calls this for the events the notification destination subscribes to:
 *   transaction.completed                 a purchase: email the buyer a license key
 *   adjustment.created / .updated         a refund or chargeback: withdraw the key
 * Paddle is the merchant of record, so the order id is its transaction id (txn_…), which
 * can't clash with Buy Me a Coffee's numeric ones.
 *
 * deps: { secret, apiKey, apiBase, productId, privateKey, store, sendEmail, fetch, log, now }
 *
 * Paddle wants an answer within 5 seconds and retries anything else (non-2xx or slower) for
 * up to three days, so a failed customer lookup or email answers 500 and is tried again.
 */
export async function handlePaddleWebhook(req, deps) {
  const { secret, productId, store, log = console.log, now = Date.now } = deps
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!secret || !productId) return json(500, { error: 'Paddle is not configured' })

  const raw = await req.text()
  if (!verifyPaddleSignature(req.headers.get('paddle-signature'), raw, secret, now())) {
    return json(401, { error: 'invalid signature' })
  }
  let event
  try {
    event = JSON.parse(raw)
  } catch {
    return json(400, { error: 'invalid JSON' })
  }
  const type = event.event_type
  const data = event.data || {}

  if (type === 'transaction.completed') {
    const items = Array.isArray(data.items) ? data.items : []
    if (!items.some((item) => item?.price?.product_id === productId)) {
      return json(200, { ignored: 'not a Close Reader purchase' })
    }
    const order = String(data.id || '')
    if (!order || !data.customer_id) {
      log(`transaction ${order}: no customer, no license sent`)
      return json(200, { ignored: 'no customer' })
    }
    // a retry after the email went out: don't ask Paddle for the customer again
    if ((await store.get(`orders/${order}`, { type: 'json' }))?.emailed) return json(200, { already: order })

    let customer
    try {
      customer = await paddleCustomer(data.customer_id, { ...deps, fetch: deps.fetch || globalThis.fetch })
    } catch (err) {
      log(`order ${order}: customer lookup failed: ${err.message}`)
      return json(500, { error: 'customer lookup failed; will be retried' })
    }
    const email = normalizeEmail(customer.email)
    if (!email) {
      log(`order ${order}: customer ${data.customer_id} has no email, no license sent`)
      return json(200, { ignored: 'no email' })
    }
    return issueLicense({ order, email, name: customer.name || '', transaction: order, source: 'paddle' }, deps)
  }

  if (type === 'adjustment.created' || type === 'adjustment.updated') {
    const order = String(data.transaction_id || '')
    // adjustments don't name the product, so only orders this webhook issued a key for count
    const record = order && await store.get(`orders/${order}`, { type: 'json' })
    if (!record) return json(200, { ignored: 'not a Close Reader order' })
    const approved = data.status === 'approved'
    if (approved && data.action === 'refund' && data.type !== 'partial') {
      return revokeLicense(order, { reason: 'refund', email: record.email }, deps)
    }
    if (approved && data.action === 'chargeback') {
      return revokeLicense(order, { reason: 'chargeback', email: record.email }, deps)
    }
    if (approved && data.action === 'chargeback_reverse') {   // the dispute went our way
      await store.delete(`revoked/${order}`)
      log(`order ${order}: chargeback reversed, license restored`)
      return json(200, { restored: order })
    }
    return json(200, { ignored: `${data.action} ${data.status}` })
  }

  return json(200, { ignored: type })
}

// ---------------------------------------------------------------- update download

/**
 * The app asks here for an update:  GET ?version=0.2.0&arch=arm64  (Windows and Linux add
 * &os=windows / &os=linux) with "Authorization: Bearer <license key>". A valid key gets a
 * short-lived link to the .dmg, the Windows setup .exe or the Linux .AppImage, which is an
 * asset of the GitHub release v<version> (or <version>) in the private app repository.
 *
 * deps: { publicKey, store, revokedOrders, githubToken, githubRepo, fetch }
 */
export async function handleDownload(req, deps) {
  const { publicKey, store, revokedOrders = [], githubToken, githubRepo, fetch = globalThis.fetch } = deps
  const key = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  const license = readLicense(publicKey, key)
  if (!license) return json(401, { error: 'This license key is not valid.' })
  if (revokedOrders.includes(license.order) || await store.get(`revoked/${license.order}`)) {
    return json(403, { error: 'This license key has been withdrawn. Write to info@techstorian.com if you think this is a mistake.' })
  }

  const params = new URL(req.url).searchParams
  const version = params.get('version') || ''
  const arch = params.get('arch') || ''
  const os = params.get('os') || 'macos'              // apps before 0.3 send no os
  if (!/^\d+(\.\d+){0,3}$/.test(version) || !ARCHES.has(arch) || !Object.hasOwn(DOWNLOADS, os)) {
    return json(400, { error: 'Unknown version or architecture.' })
  }
  const { name, computer } = DOWNLOADS[os](version, arch)

  const github = (path, accept = 'application/vnd.github+json') => fetch(
    `https://api.github.com/repos/${githubRepo}${path}`, {
      headers: {
        authorization: `Bearer ${githubToken}`,
        accept,
        'x-github-api-version': '2022-11-28',
        'user-agent': 'techstorian-close-reader',
      },
      redirect: 'manual',
    })

  // the release may be tagged v0.2.0 or 0.2.0
  let release = await github(`/releases/tags/v${version}`)
  if (release.status === 404) release = await github(`/releases/tags/${version}`)
  if (release.status === 404) return json(404, { error: `Version ${version} is not available for download.` })
  if (!release.ok) return json(502, { error: `The download server could not be reached (${release.status}).` })
  const asset = ((await release.json()).assets || []).find((a) => a.name === name)
  if (!asset) return json(404, { error: `There is no download of version ${version} for ${computer}.` })

  // GitHub answers with a redirect to a signed link that works for a few minutes
  const file = await github(`/releases/assets/${asset.id}`, 'application/octet-stream')
  const url = file.headers.get('location')
  if (file.status < 300 || file.status >= 400 || !url) {
    return json(502, { error: `The download server could not be reached (${file.status}).` })
  }
  return json(200, { url, name, size: asset.size })
}

// ---------------------------------------------------------------- email (Proton Mail, SMTP)

export const DOWNLOAD_PAGE = 'https://techstorian.com/close-reader/download/'

// The key travels in the link's #fragment, which browsers never send to a server.
export const downloadLink = (key) => `${DOWNLOAD_PAGE}#key=${encodeURIComponent(key)}`

export function licenseEmail({ key }) {
  const link = downloadLink(key)
  const text = `Thank you for buying Close Reader.

Your license key:

${key}

Keep this email. The key gives you every future update of Close Reader.

Download Close Reader for your computer:
${link}

To use the key, open Close Reader, choose Help > Enter license key… and paste the key.
When a new version comes out, Close Reader offers to download it for you.

Questions? Just reply to this email.

techstorian
https://techstorian.com/close-reader/
`
  const html = `<p>Thank you for buying Close Reader.</p>
<p>Your license key:</p>
<p style="font-family: Menlo, Consolas, monospace; font-size: 13px; word-break: break-all; background: #f4efe6; padding: 12px; border-radius: 4px;">${key}</p>
<p>Keep this email. The key gives you every future update of Close Reader.</p>
<p><a href="${link}">Download Close Reader</a> for your computer.</p>
<p>To use the key, open Close Reader, choose <b>Help ▸ Enter license key…</b> and paste the key.
When a new version comes out, Close Reader offers to download it for you.</p>
<p>Questions? Just reply to this email.</p>
<p>techstorian<br><a href="https://techstorian.com/close-reader/">techstorian.com/close-reader</a></p>`
  return { subject: 'Your Close Reader license key', text, html }
}

// Proton's SMTP submission: the user is the custom-domain address the token belongs to
// (Proton ▸ Settings ▸ IMAP/SMTP ▸ SMTP tokens), and mail is sent from that address.
// Paddle waits 5 s for an answer (Buy Me a Coffee 15 s), so the timeouts are short: a slow
// attempt fails, and the shop sends the notification again.
export const SMTP = { host: 'smtp.protonmail.ch', port: 587 }

export function smtpSender({ user, token, replyTo, transport }) {
  if (!transport && (!user || !token)) throw new Error('SMTP_USER and SMTP_TOKEN must be set')
  const mailer = transport || nodemailer.createTransport({
    ...SMTP,
    secure: false,
    requireTLS: true,                     // STARTTLS, never plain text
    auth: { user, pass: token },
    connectionTimeout: 2000,
    greetingTimeout: 2000,
    socketTimeout: 3000,
  })
  return async ({ to, key, order }) => {
    const { subject, text, html } = licenseEmail({ key })
    await mailer.sendMail({
      from: { name: 'Close Reader', address: user },
      to,
      replyTo: replyTo || undefined,
      subject,
      text,
      html,
      headers: { 'X-Close-Reader-Order': String(order) },
    })
  }
}
