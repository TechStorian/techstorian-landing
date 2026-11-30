// Paddle checkout for Close Reader, switched on by two build-time environment variables
// (Netlify ▸ Site configuration ▸ Environment variables):
//   VITE_PADDLE_CLIENT_TOKEN   client-side token (Paddle ▸ Developer tools ▸ Authentication).
//                              A sandbox token starts with test_, a live one with live_.
//   VITE_PADDLE_PRICE_ID       the price of Close Reader (pri_…)
// Both are public by design. Without them the Buy links go to Buy Me a Coffee as before, and
// the legal pages (src/legal.ts) describe Buy Me a Coffee.
//
// Paddle.js is only loaded when someone clicks Buy, or arrives with a link from Paddle
// (?_ptxn=…, used for invoices and payment updates), so other visitors never contact Paddle.
import { closeReader } from './content'

const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN ?? ''
const priceId = import.meta.env.VITE_PADDLE_PRICE_ID ?? ''

export const paddleEnabled = Boolean(token && priceId)

// where Buy links point: the checkout opens on click, so the href is for new tabs and the like
export const buyHref = paddleEnabled ? '/close-reader/#price' : closeReader.buyUrl

const PADDLE_JS = 'https://cdn.paddle.com/paddle/v2/paddle.js'
// after payment Paddle sends the buyer here; the license email follows within a minute
const SUCCESS_PATH = '/close-reader/download/?purchased=1'

interface PaddleJs {
  Environment: { set(environment: 'sandbox'): void }
  Initialize(options: { token: string }): void
  Checkout: { open(options: Record<string, unknown>): void }
}

declare global {
  interface Window {
    Paddle?: PaddleJs
  }
}

let loading: Promise<PaddleJs> | null = null

function loadPaddle(): Promise<PaddleJs> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = PADDLE_JS
    script.async = true
    script.onload = () => {
      const paddle = window.Paddle
      if (!paddle) return reject(new Error('Paddle.js did not start'))
      if (token.startsWith('test_')) paddle.Environment.set('sandbox')
      paddle.Initialize({ token })
      resolve(paddle)
    }
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new Error('Paddle.js could not be loaded'))
    }
    document.head.appendChild(script)
  })
  return loading
}

async function openCheckout() {
  const paddle = await loadPaddle()
  paddle.Checkout.open({
    items: [{ priceId, quantity: 1 }],
    settings: {
      displayMode: 'overlay',
      theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
      successUrl: new URL(SUCCESS_PATH, window.location.origin).href,
    },
  })
}

/** Click handler for Buy links: opens Paddle's checkout when it is set up, else follows the link. */
export function buy(event: MouseEvent) {
  if (!paddleEnabled) return
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  openCheckout().catch(() => {
    window.alert(
      'The checkout could not be loaded. A content blocker may be stopping it: allow ' +
        'cdn.paddle.com on this page, or write to info@techstorian.com.',
    )
  })
}

/** On a page that Paddle's links lead to: let Paddle.js open the transaction in ?_ptxn=. */
export function openPaddleLink() {
  if (paddleEnabled && new URLSearchParams(window.location.search).has('_ptxn')) {
    loadPaddle().catch(() => {})
  }
}
