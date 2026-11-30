// Entry for /privacy/ and /refunds/: the page's <div id="app" data-doc="…"> picks the policy.
import { createApp } from 'vue'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './assets/main.css'
import LegalPage from './LegalPage.vue'
import { privacyPolicy, refundPolicy } from './legal'

const el = document.getElementById('app')!
const doc = el.dataset.doc === 'refunds' ? refundPolicy : privacyPolicy

createApp(LegalPage, { doc }).mount(el)
