/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Paddle checkout (src/paddle.ts); set in Netlify, read at build time
  readonly VITE_PADDLE_CLIENT_TOKEN?: string
  readonly VITE_PADDLE_PRICE_ID?: string
}
