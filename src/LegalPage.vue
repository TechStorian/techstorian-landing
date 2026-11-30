<script setup lang="ts">
import AppHeader from './components/AppHeader.vue'
import AppFooter from './components/AppFooter.vue'
import { links } from './content'
import { seller, type LegalDoc } from './legal'

const props = defineProps<{ doc: LegalDoc }>()

const sellerLines = [
  seller.name,
  seller.owner,
  seller.address || seller.location,
  seller.cvr ? `CVR ${seller.cvr}` : '',
].filter(Boolean)

const others = [
  { href: links.terms, label: 'Terms and conditions' },
  { href: links.privacy, label: 'Privacy policy' },
  { href: links.refunds, label: 'Refund policy' },
  { href: links.closeReader, label: 'Close Reader' },
].filter((l) => l.label !== props.doc.title)
</script>

<template>
  <a class="skip" href="#main">Skip to content</a>
  <AppHeader home="/" />
  <main id="main">
    <section class="hero">
      <div class="wrap">
        <p class="label eyebrow">{{ doc.eyebrow }}</p>
        <h1>{{ doc.title }}</h1>
        <p class="label updated">Last updated {{ doc.updated }}</p>
        <p class="lede">{{ doc.intro }}</p>
      </div>
    </section>

    <section class="body">
      <div class="wrap">
        <article>
          <section v-for="(s, i) in doc.sections" :key="s.heading" class="clause">
            <p class="num">{{ String(i + 1).padStart(2, '0') }}</p>
            <div>
              <h2>{{ s.heading }}</h2>
              <p v-for="p in s.paragraphs" :key="p">{{ p }}</p>
              <ul v-if="s.list">
                <li v-for="item in s.list" :key="item">{{ item }}</li>
              </ul>
              <p v-for="l in s.links" :key="l.href">
                <a class="text-link" :href="l.href" rel="noopener">{{ l.label }}</a>
              </p>
            </div>
          </section>

          <section class="clause contact">
            <p class="num">—</p>
            <div>
              <h2>Contact</h2>
              <p>
                <template v-for="(line, i) in sellerLines" :key="line">
                  <br v-if="i" />{{ line }}
                </template>
              </p>
              <p>
                <a class="text-link" :href="`mailto:${seller.email}`">{{ seller.email }}</a>
              </p>
            </div>
          </section>
        </article>

        <nav class="others label" aria-label="Related pages">
          <a v-for="l in others" :key="l.href" :href="l.href">{{ l.label }} →</a>
        </nav>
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
  padding: clamp(48px, 8vw, 96px) 0 clamp(40px, 6vw, 64px);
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

.updated {
  margin-top: 18px;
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

article {
  border-top: 1px solid var(--ink);
}

.clause {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  padding: 28px 0 32px;
  border-bottom: 1px solid var(--rule);
}

@media (min-width: 880px) {
  .clause {
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 40px;
  }
}

.num {
  font-family: var(--mono);
  font-size: 0.75rem;
  color: var(--oxblood);
  padding-top: 6px;
}

.clause h2 {
  font-size: 1.6rem;
}

.clause p,
.clause ul {
  max-width: 64ch;
  margin-top: 12px;
  color: var(--ink-soft);
}

.clause ul {
  padding-left: 1.2em;
}

.clause li + li {
  margin-top: 8px;
}

.clause li::marker {
  color: var(--oxblood);
}

.others {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 28px;
  margin-top: 32px;
}

.others a {
  text-decoration: none;
  color: var(--oxblood);
}

.others a:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
