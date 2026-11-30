<script setup lang="ts">
// /close-reader/download/ — where buyers get the app. The license email links here with the
// key in the #fragment (never sent to a server); Paddle's checkout sends buyers here after
// payment with ?purchased=1, before the email has arrived. The download itself comes from
// the same server the app uses for updates (/api/close-reader/download).
import { computed, onMounted, ref } from 'vue'
import AppHeader from './components/AppHeader.vue'
import AppFooter from './components/AppFooter.vue'
import { contact, links } from './content'

type Os = 'macos' | 'windows' | 'linux'
interface Target {
  id: string
  os: Os
  arch: 'arm64' | 'x86_64'
  label: string
  note: string
}

const targets: Target[] = [
  { id: 'mac-arm', os: 'macos', arch: 'arm64', label: 'macOS · Apple silicon', note: 'Macs with M1 or newer' },
  { id: 'mac-intel', os: 'macos', arch: 'x86_64', label: 'macOS · Intel', note: 'Macs with an Intel processor' },
  { id: 'windows', os: 'windows', arch: 'x86_64', label: 'Windows', note: '64-bit installer' },
  { id: 'linux', os: 'linux', arch: 'x86_64', label: 'Linux', note: 'AppImage, x86-64' },
]

const params = new URLSearchParams(window.location.search)
const purchased = params.has('purchased')
const key = ref(new URLSearchParams(window.location.hash.slice(1)).get('key') ?? '')
const version = ref('')
const minimumMacos = ref('')
const recommended = ref('')
const busy = ref('')
const error = ref('')

const cleanKey = computed(() => key.value.replace(/\s+/g, ''))
const keyLooksRight = computed(() => /^CR1\.[\w-]+\.[\w-]+$/.test(cleanKey.value))
const keyHint = computed(() =>
  cleanKey.value && !keyLooksRight.value
    ? 'That doesn’t look like a whole license key. It starts with CR1. and is one long line: copy all of it from the email.'
    : '',
)

async function detectPlatform() {
  const ua = navigator.userAgent
  if (/Windows/.test(ua)) return 'windows'
  if (/Linux/.test(ua) && !/Android/.test(ua)) return 'linux'
  if (!/Macintosh|Mac OS X/.test(ua)) return ''
  // Chromium browsers can tell Apple silicon from Intel; Safari reports Intel on both
  const uaData = (navigator as Navigator & {
    userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ architecture?: string }> }
  }).userAgentData
  try {
    const { architecture } = (await uaData?.getHighEntropyValues(['architecture'])) ?? {}
    if (architecture === 'x86') return 'mac-intel'
  } catch {
    // no hint: most Macs sold since 2020 have Apple silicon
  }
  return 'mac-arm'
}

onMounted(async () => {
  recommended.value = await detectPlatform()
  try {
    const res = await fetch('/close-reader/latest.json', { cache: 'no-store' })
    const feed = await res.json()
    version.value = String(feed.version || '')
    minimumMacos.value = String(feed.minimum_macos || '')
  } catch {
    error.value = 'The latest version could not be looked up. Reload the page to try again.'
  }
})

async function download(t: Target) {
  error.value = ''
  if (!keyLooksRight.value) {
    error.value = 'Paste your license key first.'
    return
  }
  busy.value = t.id
  try {
    const query = new URLSearchParams({ version: version.value, arch: t.arch, os: t.os })
    const res = await fetch(`/api/close-reader/download?${query}`, {
      headers: { authorization: `Bearer ${cleanKey.value}` },
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok || !body.url) {
      error.value = body.error || `The download could not be started (${res.status}).`
      return
    }
    window.location.assign(body.url)
  } catch {
    error.value = 'The download server could not be reached. Check your connection and try again.'
  } finally {
    busy.value = ''
  }
}

const lostKeyHref = `mailto:${contact.email}?subject=${encodeURIComponent('Close Reader license key')}`
</script>

<template>
  <a class="skip" href="#main">Skip to content</a>
  <AppHeader home="/" />
  <main id="main">
    <section class="hero">
      <div class="wrap">
        <p class="label eyebrow">Close Reader · Download</p>
        <h1 v-if="purchased && !key">Thank you</h1>
        <h1 v-else>Download Close <em>Reader</em></h1>
        <p v-if="purchased && !key" class="lede">
          Your license key and a download link are on their way to your inbox. They usually arrive
          within a minute; if not, look in your spam folder. You can also paste the key below as
          soon as you have it.
        </p>
        <p v-else class="lede">
          Choose your computer below. Your license key is checked, and the download starts
          straight away.
        </p>
      </div>
    </section>

    <section class="body">
      <div class="wrap">
        <div class="panel">
          <label class="label" for="key">License key</label>
          <textarea
            id="key"
            v-model="key"
            rows="3"
            spellcheck="false"
            autocomplete="off"
            placeholder="CR1.…"
          />
          <p v-if="keyHint" class="hint">{{ keyHint }}</p>

          <p class="label version">
            <template v-if="version">Version {{ version }}</template>
            <template v-if="minimumMacos"> · macOS {{ minimumMacos }} or newer</template>
          </p>

          <ul class="targets">
            <li v-for="t in targets" :key="t.id">
              <button
                type="button"
                class="btn"
                :class="t.id === recommended ? 'btn-primary' : 'btn-ghost'"
                :disabled="!version || !!busy"
                @click="download(t)"
              >
                {{ busy === t.id ? 'Preparing…' : t.label }}
                <span class="arrow">↓</span>
              </button>
              <span class="note">{{ t.note }}<template v-if="t.id === recommended"> · this computer</template></span>
            </li>
          </ul>

          <p v-if="error" class="error" role="alert">{{ error }}</p>
        </div>

        <ul class="after">
          <li>
            <strong>On a Mac,</strong> macOS asks you to allow Close Reader the first time you open
            it. <a class="text-link" :href="`${links.closeReader}#install`">How to allow it</a>.
          </li>
          <li>
            <strong>Keep your key.</strong> In Close Reader, choose Help ▸ Enter license key… and
            paste it: Close Reader then offers every update as it comes out.
          </li>
          <li>
            <strong>Lost your key?</strong> <a class="text-link" :href="lostKeyHref">Write to us</a>
            from the address you bought with, and we’ll send it again.
          </li>
        </ul>
      </div>
    </section>
  </main>
  <AppFooter />
</template>

<style scoped>
.skip {
  position: absolute;
  left: 16px;
  top: -60px;
  z-index: 100;
  padding: 10px 16px;
  background: var(--oxblood);
  color: var(--paper);
  font-family: var(--mono);
  font-size: 0.8rem;
}

.skip:focus {
  top: 12px;
}

.hero {
  padding: clamp(48px, 8vw, 96px) 0 clamp(32px, 5vw, 48px);
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.eyebrow::before {
  content: '';
  width: 28px;
  height: 1px;
  background: var(--oxblood);
}

h1 {
  margin-top: 22px;
  font-size: clamp(2.6rem, 7vw, 4.6rem);
  line-height: 0.98;
  letter-spacing: -0.03em;
  font-weight: 350;
}

h1 em {
  color: var(--oxblood);
  font-weight: 400;
}

.lede {
  margin-top: 22px;
  max-width: 58ch;
  font-size: clamp(1.15rem, 2vw, 1.3rem);
  line-height: 1.5;
  color: var(--ink-soft);
}

.body {
  padding-bottom: clamp(72px, 10vw, 128px);
}

.panel {
  max-width: 760px;
  padding: clamp(22px, 4vw, 36px);
  background: var(--card);
  border: 1px solid var(--rule);
  border-radius: 6px;
  box-shadow: var(--shadow-card);
}

textarea {
  display: block;
  width: 100%;
  margin-top: 10px;
  padding: 12px 14px;
  border: 1px solid var(--rule-strong);
  border-radius: 4px;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--mono);
  font-size: 0.85rem;
  line-height: 1.5;
  word-break: break-all;
  resize: vertical;
}

textarea:focus {
  outline: 2px solid var(--oxblood);
  outline-offset: 1px;
}

.hint,
.error {
  margin-top: 10px;
  font-size: 1rem;
}

.hint {
  color: var(--ink-soft);
}

.error {
  color: var(--invalid);
}

.version {
  margin-top: 26px;
  min-height: 1.2em;
}

.targets {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

@media (min-width: 640px) {
  .targets {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.targets li {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.targets .btn {
  cursor: pointer;
  background-color: transparent;
}

.targets .btn-primary {
  background: var(--oxblood);
}

.targets .btn:disabled {
  cursor: default;
  opacity: 0.55;
}

.note {
  font-family: var(--mono);
  font-size: 0.72rem;
  color: var(--ink-faint);
}

.after {
  max-width: 64ch;
  margin: 32px 0 0;
  padding: 0;
  list-style: none;
  color: var(--ink-soft);
}

.after li + li {
  margin-top: 12px;
}

.after strong {
  color: var(--ink);
  font-weight: 500;
}
</style>
