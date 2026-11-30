// node --test scripts/test-close-reader.mjs  — the Close Reader endpoints, without Netlify.
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { test } from 'node:test'

import nodemailer from 'nodemailer'

import {
  downloadLink, handleDownload, handlePaddleWebhook, handleWebhook, smtpSender, verifyPaddleSignature,
} from '../netlify/lib/close-reader.mjs'
import { createLicense, generateKeyPair, loadPrivateKey, readLicense } from '../netlify/lib/license.mjs'

const pair = generateKeyPair()
const privateKey = loadPrivateKey(pair.privateKey)
const SECRET = 'whsec_test'

function memoryStore() {
  const data = new Map()
  return {
    data,
    async get(k, opts) { return data.has(k) ? (opts?.type === 'json' ? data.get(k) : JSON.stringify(data.get(k))) : null },
    async setJSON(k, v) { data.set(k, structuredClone(v)) },
    async delete(k) { data.delete(k) },
  }
}

function webhookRequest(event, secret = SECRET) {
  const body = JSON.stringify(event)
  const sig = crypto.createHmac('sha256', secret).update(body).digest('hex')
  return new Request('https://techstorian.com/api/close-reader/bmc-webhook', {
    method: 'POST', body, headers: { 'x-signature-sha256': sig, 'content-type': 'application/json' },
  })
}

const purchase = (over = {}) => ({
  event_id: 7, type: 'extra_purchase.created', live_mode: true, created: 1764240000, attempt: 1,
  data: {
    id: 4242, transaction_id: 'pi_123', supporter_email: 'Jane.Doe@Example.org', supporter_name: 'Jane',
    status: 'succeeded', refunded: 'false', support_type: 'Extra',
    extras: [{ id: 603121, object: 'extra', title: 'Close Reader', amount: 15, quantity: 1 }],
  },
  ...over,
})

function setup() {
  const store = memoryStore()
  const sent = []
  let failEmail = false
  const deps = {
    secret: SECRET, privateKey, extraId: '603121', store, log: () => {},
    sendEmail: async (m) => { if (failEmail) throw new Error('smtp down'); sent.push(m) },
  }
  return { store, sent, deps, failNext: (v) => { failEmail = v } }
}

test('keys round-trip and reject tampering', () => {
  const key = createLicense(privateKey, { email: ' A@B.org ', order: 1 })
  assert.deepEqual(readLicense(privateKey, key), { email: 'a@b.org', order: '1' })
  assert.deepEqual(readLicense(privateKey, key.replace(/(.{40})/g, '$1\n  ')), { email: 'a@b.org', order: '1' })
  const [p, payload, sig] = key.split('.')
  const forged = Buffer.from(JSON.stringify({ e: 'evil@x.org', o: '1' })).toString('base64url')
  assert.equal(readLicense(privateKey, `${p}.${forged}.${sig}`), null)
  assert.equal(readLicense(loadPrivateKey(generateKeyPair().privateKey), key), null)
  assert.equal(readLicense(privateKey, 'garbage'), null)
  assert.equal(createLicense(privateKey, { email: 'a@b.org', order: 1 }), key)   // deterministic
  assert.ok(payload)
})

test('purchase: one email with a valid key, retries do not resend', async () => {
  const { store, sent, deps } = setup()
  let res = await handleWebhook(webhookRequest(purchase()), deps)
  assert.equal(res.status, 200)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'jane.doe@example.org')
  assert.deepEqual(readLicense(privateKey, sent[0].key), { email: 'jane.doe@example.org', order: '4242' })
  assert.equal(store.data.get('orders/4242').emailed, true)
  res = await handleWebhook(webhookRequest(purchase({ attempt: 2 })), deps)
  res = await handleWebhook(webhookRequest(purchase({ type: 'extra_purchase.updated' })), deps)
  assert.equal(sent.length, 1)
})

test('bad signature, other items and test events are not acted on', async () => {
  const { sent, store, deps } = setup()
  assert.equal((await handleWebhook(webhookRequest(purchase(), 'wrong'), deps)).status, 401)
  const other = purchase()
  other.data.extras = [{ id: 1, title: 'Something else' }]
  assert.equal((await handleWebhook(webhookRequest(other), deps)).status, 200)
  assert.equal((await handleWebhook(webhookRequest(purchase({ live_mode: false })), deps)).status, 200)
  const donation = { type: 'donation.created', live_mode: true, data: { id: 9, supporter_email: 'x@y.z' } }
  assert.equal((await handleWebhook(webhookRequest(donation), deps)).status, 200)
  assert.equal(sent.length, 0)
  assert.equal(store.data.size, 0)
})

test('email failure answers 500 so Buy Me a Coffee retries, and the retry sends', async () => {
  const { sent, deps, failNext } = setup()
  failNext(true)
  assert.equal((await handleWebhook(webhookRequest(purchase()), deps)).status, 500)
  failNext(false)
  assert.equal((await handleWebhook(webhookRequest(purchase({ attempt: 2 })), deps)).status, 200)
  assert.equal(sent.length, 1)
})

// ------------------------------------------------------------------ Paddle webhook

const PADDLE_SECRET = 'pdl_ntfset_test'
const PRODUCT = 'pro_closereader'
const NOW = 1_764_500_000_000

function paddleRequest(event, { secret = PADDLE_SECRET, ts = NOW / 1000, header } = {}) {
  const body = JSON.stringify(event)
  const h1 = crypto.createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')
  return new Request('https://techstorian.com/api/close-reader/paddle-webhook', {
    method: 'POST', body,
    headers: { 'paddle-signature': header ?? `ts=${ts};h1=${h1}`, 'content-type': 'application/json' },
  })
}

const completed = (over = {}) => ({
  event_id: 'evt_1', event_type: 'transaction.completed', occurred_at: '2026-11-30T10:00:00Z',
  data: {
    id: 'txn_01abc', status: 'completed', customer_id: 'ctm_01jane',
    items: [{ quantity: 1, price: { id: 'pri_eur', product_id: PRODUCT } }],
    ...over,
  },
})

const adjustment = (over = {}) => ({
  event_id: 'evt_2', event_type: 'adjustment.updated',
  data: { id: 'adj_1', action: 'refund', type: 'full', status: 'approved', transaction_id: 'txn_01abc', ...over },
})

function paddleSetup({ customer = { id: 'ctm_01jane', email: 'Jane.Doe@Example.org', name: 'Jane' }, apiStatus = 200 } = {}) {
  const base = setup()
  const lookups = []
  const fetch = async (url, init) => {
    lookups.push({ url, init })
    return apiStatus === 200 ? Response.json({ data: customer }) : new Response('{}', { status: apiStatus })
  }
  const deps = {
    ...base.deps, secret: PADDLE_SECRET, productId: PRODUCT, apiKey: 'pdl_sdbx_apikey_x',
    apiBase: 'https://sandbox-api.paddle.com', fetch, now: () => NOW,
  }
  return { ...base, deps, lookups }
}

test('paddle signature: checked against the timestamped body, with rotation and expiry', () => {
  const body = '{"a":1}'
  const ts = NOW / 1000
  const h1 = crypto.createHmac('sha256', PADDLE_SECRET).update(`${ts}:${body}`).digest('hex')
  assert.ok(verifyPaddleSignature(`ts=${ts};h1=${h1}`, body, PADDLE_SECRET, NOW))
  assert.ok(verifyPaddleSignature(`ts=${ts};h1=${'0'.repeat(64)};h1=${h1}`, body, PADDLE_SECRET, NOW))
  assert.ok(!verifyPaddleSignature(`ts=${ts};h1=${h1}`, '{"a":2}', PADDLE_SECRET, NOW))
  assert.ok(!verifyPaddleSignature(`ts=${ts + 1};h1=${h1}`, body, PADDLE_SECRET, NOW))
  assert.ok(!verifyPaddleSignature(`ts=${ts};h1=${h1}`, body, PADDLE_SECRET, NOW + 10 * 60 * 1000))
  assert.ok(!verifyPaddleSignature(`h1=${h1}`, body, PADDLE_SECRET, NOW))
  assert.ok(!verifyPaddleSignature('', body, PADDLE_SECRET, NOW))
})

test('paddle purchase: looks up the buyer, emails one key, retries do not resend', async () => {
  const { store, sent, deps, lookups } = paddleSetup()
  const res = await handlePaddleWebhook(paddleRequest(completed()), deps)
  assert.equal(res.status, 200)
  assert.equal(lookups[0].url, 'https://sandbox-api.paddle.com/customers/ctm_01jane')
  assert.equal(lookups[0].init.headers.authorization, 'Bearer pdl_sdbx_apikey_x')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'jane.doe@example.org')
  assert.deepEqual(readLicense(privateKey, sent[0].key), { email: 'jane.doe@example.org', order: 'txn_01abc' })
  const record = store.data.get('orders/txn_01abc')
  assert.equal(record.emailed, true)
  assert.equal(record.source, 'paddle')
  assert.equal(record.name, 'Jane')
  assert.equal((await handlePaddleWebhook(paddleRequest(completed()), deps)).status, 200)
  assert.equal(sent.length, 1)
  assert.equal(lookups.length, 1)
})

test('paddle: bad or stale signature, other products and other events are not acted on', async () => {
  const { sent, store, deps, lookups } = paddleSetup()
  assert.equal((await handlePaddleWebhook(paddleRequest(completed(), { secret: 'wrong' }), deps)).status, 401)
  assert.equal((await handlePaddleWebhook(paddleRequest(completed(), { ts: NOW / 1000 - 3600 }), deps)).status, 401)
  assert.equal((await handlePaddleWebhook(paddleRequest(completed(), { header: '' }), deps)).status, 401)
  const other = completed({ items: [{ quantity: 1, price: { id: 'pri_x', product_id: 'pro_other' } }] })
  assert.deepEqual(await (await handlePaddleWebhook(paddleRequest(other), deps)).json(), { ignored: 'not a Close Reader purchase' })
  const created = { event_type: 'transaction.created', data: completed().data }
  assert.equal((await handlePaddleWebhook(paddleRequest(created), deps)).status, 200)
  assert.equal((await handlePaddleWebhook(new Request('https://x/', { method: 'GET' }), deps)).status, 405)
  assert.equal((await handlePaddleWebhook(paddleRequest(completed()), { ...deps, secret: '' })).status, 500)
  assert.equal(sent.length, 0)
  assert.equal(store.data.size, 0)
  assert.equal(lookups.length, 0)
})

test('paddle: a failed customer lookup or email answers 500 so Paddle retries', async () => {
  const down = paddleSetup({ apiStatus: 503 })
  assert.equal((await handlePaddleWebhook(paddleRequest(completed()), down.deps)).status, 500)
  assert.equal(down.sent.length, 0)

  const { sent, deps, failNext } = paddleSetup()
  failNext(true)
  assert.equal((await handlePaddleWebhook(paddleRequest(completed()), deps)).status, 500)
  failNext(false)
  assert.equal((await handlePaddleWebhook(paddleRequest(completed()), deps)).status, 200)
  assert.equal(sent.length, 1)

  const odd = paddleSetup()
  const res = await handlePaddleWebhook(paddleRequest(completed({ customer_id: '../admin' })), odd.deps)
  assert.equal(res.status, 500)
  assert.equal(odd.lookups.length, 0)
})

test('paddle: full refunds and chargebacks withdraw the key, a reversed chargeback restores it', async () => {
  const { store, deps } = paddleSetup()
  const gh = githubFake()
  const download = { publicKey: privateKey, store, githubToken: 't', githubRepo: 'o/r', fetch: gh.fetch }
  await handlePaddleWebhook(paddleRequest(completed()), deps)
  const key = store.data.get('orders/txn_01abc').key
  const status = async () => (await handleDownload(downloadRequest(key), download)).status

  // pending, rejected and partial refunds change nothing
  for (const over of [{ status: 'pending_approval' }, { status: 'rejected' }, { type: 'partial' }, { action: 'credit' }]) {
    await handlePaddleWebhook(paddleRequest(adjustment(over)), deps)
  }
  assert.equal(await status(), 200)

  await handlePaddleWebhook(paddleRequest(adjustment()), deps)
  assert.equal(await status(), 403)
  assert.equal(store.data.get('revoked/txn_01abc').reason, 'refund')

  await store.delete('revoked/txn_01abc')
  await handlePaddleWebhook(paddleRequest(adjustment({ action: 'chargeback' })), deps)
  assert.equal(await status(), 403)
  await handlePaddleWebhook(paddleRequest(adjustment({ action: 'chargeback_reverse' })), deps)
  assert.equal(await status(), 200)

  // adjustments to orders without a Close Reader key are ignored
  const res = await handlePaddleWebhook(paddleRequest(adjustment({ transaction_id: 'txn_other' })), deps)
  assert.deepEqual(await res.json(), { ignored: 'not a Close Reader order' })
  assert.ok(!store.data.has('revoked/txn_other'))
})

// ------------------------------------------------------------------ download

function githubFake() {
  const calls = []
  const fetch = async (url, init) => {
    calls.push({ url, init })
    if (url.endsWith('/releases/tags/v0.2.0') || url.endsWith('/releases/tags/0.3.0')) {
      return Response.json({ assets: [
        { id: 77, name: 'Close-Reader-0.2.0-macOS-arm64.dmg', size: 123 },
        { id: 78, name: 'Close-Reader-0.2.0-Windows-x86_64-setup.exe', size: 456 },
        { id: 79, name: 'Close-Reader-0.2.0-Linux-x86_64.AppImage', size: 789 },
      ] })
    }
    if (url.endsWith('/releases/assets/77')) {
      return new Response(null, { status: 302, headers: { location: 'https://objects.example/signed?x=1' } })
    }
    if (url.endsWith('/releases/assets/78')) {
      return new Response(null, { status: 302, headers: { location: 'https://objects.example/signed?x=2' } })
    }
    if (url.endsWith('/releases/assets/79')) {
      return new Response(null, { status: 302, headers: { location: 'https://objects.example/signed?x=3' } })
    }
    return new Response('{}', { status: 404 })
  }
  return { fetch, calls }
}

const downloadRequest = (key, query = 'version=0.2.0&arch=arm64') => new Request(
  `https://techstorian.com/api/close-reader/download?${query}`,
  { headers: key ? { authorization: `Bearer ${key}` } : {} })

test('download: valid key gets the signed link', async () => {
  const { store } = setup()
  const gh = githubFake()
  const deps = { publicKey: privateKey, store, githubToken: 't', githubRepo: 'o/r', fetch: gh.fetch }
  const key = createLicense(privateKey, { email: 'a@b.org', order: 4242 })
  const res = await handleDownload(downloadRequest(key), deps)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { url: 'https://objects.example/signed?x=1', name: 'Close-Reader-0.2.0-macOS-arm64.dmg', size: 123 })
  assert.equal(gh.calls[0].init.headers.authorization, 'Bearer t')
  assert.equal(gh.calls[1].init.headers.accept, 'application/octet-stream')
})

test('download: Windows gets the setup program', async () => {
  const { store } = setup()
  const gh = githubFake()
  const deps = { publicKey: privateKey, store, githubToken: 't', githubRepo: 'o/r', fetch: gh.fetch }
  const key = createLicense(privateKey, { email: 'a@b.org', order: 4242 })
  const res = await handleDownload(downloadRequest(key, 'version=0.2.0&os=windows&arch=x86_64'), deps)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { url: 'https://objects.example/signed?x=2', name: 'Close-Reader-0.2.0-Windows-x86_64-setup.exe', size: 456 })
  // an explicit os=macos is the same as none
  const mac = await handleDownload(downloadRequest(key, 'version=0.2.0&os=macos&arch=arm64'), deps)
  assert.equal((await mac.json()).name, 'Close-Reader-0.2.0-macOS-arm64.dmg')
  const arm = await handleDownload(downloadRequest(key, 'version=0.2.0&os=windows&arch=arm64'), deps)
  assert.equal(arm.status, 404)
  assert.match((await arm.json()).error, /for Windows \(arm64\)/)
})

test('download: Linux gets the AppImage', async () => {
  const { store } = setup()
  const gh = githubFake()
  const deps = { publicKey: privateKey, store, githubToken: 't', githubRepo: 'o/r', fetch: gh.fetch }
  const key = createLicense(privateKey, { email: 'a@b.org', order: 4242 })
  const res = await handleDownload(downloadRequest(key, 'version=0.2.0&os=linux&arch=x86_64'), deps)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { url: 'https://objects.example/signed?x=3', name: 'Close-Reader-0.2.0-Linux-x86_64.AppImage', size: 789 })
  const arm = await handleDownload(downloadRequest(key, 'version=0.2.0&os=linux&arch=arm64'), deps)
  assert.equal(arm.status, 404)
  assert.match((await arm.json()).error, /for Linux \(arm64\)/)
})

test('download: a release tagged without the v is found too', async () => {
  const { store } = setup()
  const gh = githubFake()
  const deps = { publicKey: privateKey, store, githubToken: 't', githubRepo: 'o/r', fetch: gh.fetch }
  const key = createLicense(privateKey, { email: 'a@b.org', order: 1 })
  // the fake's 0.3.0 release lists only the 0.2.0 asset, so it gets as far as the asset check
  const res = await handleDownload(downloadRequest(key, 'version=0.3.0&arch=arm64'), deps)
  assert.equal(res.status, 404)
  assert.match((await res.json()).error, /no download of version 0\.3\.0/)
  assert.deepEqual(gh.calls.map((c) => c.url.split('/releases/')[1]), ['tags/v0.3.0', 'tags/0.3.0'])
})

test('download: refused for missing, forged, refunded or blocked keys and bad input', async () => {
  const { store, deps: hookDeps } = setup()
  const gh = githubFake()
  const deps = { publicKey: privateKey, store, githubToken: 't', githubRepo: 'o/r', fetch: gh.fetch }
  const key = createLicense(privateKey, { email: 'jane.doe@example.org', order: 4242 })
  assert.equal((await handleDownload(downloadRequest(''), deps)).status, 401)
  assert.equal((await handleDownload(downloadRequest(key.slice(0, -4) + 'AAAA'), deps)).status, 401)
  assert.equal((await handleDownload(downloadRequest(key, 'version=../x&arch=arm64'), deps)).status, 400)
  assert.equal((await handleDownload(downloadRequest(key, 'version=0.2.0&arch=ppc'), deps)).status, 400)
  assert.equal((await handleDownload(downloadRequest(key, 'version=0.2.0&os=haiku&arch=x86_64'), deps)).status, 400)
  assert.equal((await handleDownload(downloadRequest(key, 'version=0.2.0&os=toString&arch=x86_64'), deps)).status, 400)
  assert.equal((await handleDownload(downloadRequest(key, 'version=0.4.0&arch=arm64'), deps)).status, 404)
  assert.equal((await handleDownload(downloadRequest(key, 'version=0.2.0&arch=x86_64'), deps)).status, 404)
  assert.equal((await handleDownload(downloadRequest(key), { ...deps, revokedOrders: ['4242'] })).status, 403)
  // a refund through the webhook withdraws the key
  await handleWebhook(webhookRequest(purchase({ type: 'extra_purchase.refunded' })), hookDeps)
  const res = await handleDownload(downloadRequest(key), deps)
  assert.equal(res.status, 403)
  assert.match((await res.json()).error, /withdrawn/)
})

test('license email: sent from the Proton address, with the key in both parts', async () => {
  const transport = nodemailer.createTransport({ jsonTransport: true })
  const sent = []
  const spy = { sendMail: async (m) => { const info = await transport.sendMail(m); sent.push(JSON.parse(info.message)); return info } }
  const key = createLicense(privateKey, { email: 'a@b.org', order: 4242 })
  await smtpSender({ user: 'licenses@techstorian.com', replyTo: 'info@techstorian.com', transport: spy })({ to: 'a@b.org', key, order: '4242' })
  const m = sent[0]
  assert.deepEqual(m.from, { address: 'licenses@techstorian.com', name: 'Close Reader' })
  assert.deepEqual(m.to, [{ address: 'a@b.org', name: '' }])
  assert.deepEqual(m.replyTo, [{ address: 'info@techstorian.com', name: '' }])
  assert.equal(m.subject, 'Your Close Reader license key')
  assert.ok(m.text.includes(key) && m.html.includes(key))
  assert.ok(m.text.includes(downloadLink(key)) && m.html.includes(downloadLink(key)))
  assert.ok(downloadLink(key).startsWith('https://techstorian.com/close-reader/download/#key=CR1.'))
  assert.equal(m.headers['X-Close-Reader-Order'], '4242')
  assert.throws(() => smtpSender({ user: '', token: '' }), /SMTP_USER/)
})
