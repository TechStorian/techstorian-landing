// The terms and conditions (/terms/), privacy policy (/privacy/) and refund policy
// (/refunds/), rendered by LegalPage.vue.
//
// Keep these true to what the code does. If something below changes, change the text too:
//   - the payment provider: Paddle or Buy Me a Coffee, set by the Paddle checkout's
//     environment variables (src/paddle.ts)
//   - new data in the order record (netlify/lib/close-reader.mjs, handleWebhook)
//   - new network requests in the app (close-reader: close_reader/updates.py, ui/updates.py)
//   - a new host, email provider or analytics on the site
// and bump `updated`.

import { paddleEnabled } from './paddle'

export interface LegalSection {
  heading: string
  paragraphs?: string[]
  list?: string[]
  links?: { label: string; href: string }[]
}

export interface LegalDoc {
  title: string
  eyebrow: string
  updated: string
  intro: string
  sections: LegalSection[]
}

// Who sells Close Reader. Filled-in optional fields are shown on every page; add the CVR
// number and postal address once the business is registered.
export const seller = {
  name: 'techstorian',
  owner: 'Victor Harbo Johnston',
  location: 'Aarhus, Denmark',
  address: '',
  cvr: '',
  email: 'info@techstorian.com',
}

// Who takes the payment. All three documents word the purchase, the payment data and refunds
// for it. Paddle is the merchant of record: it sells Close Reader to the buyer as a reseller,
// so it is responsible for the payment, invoice, sales tax and refund. It takes over as soon
// as the Paddle checkout is configured, so the pages and the Buy buttons always agree.
const paddle = paddleEnabled

export const privacyPolicy: LegalDoc = {
  title: 'Privacy policy',
  eyebrow: 'Legal · Privacy',
  updated: '30 November 2026',
  intro:
    'What personal data techstorian handles when you visit this website, buy Close Reader or use it, why, and what your rights are. In short: the website has no cookies and no analytics, and your notes stay on your computer. We only handle what we need to sell you a license and deliver updates.',
  sections: [
    {
      heading: 'Who is responsible',
      paragraphs: [
        'techstorian is run by Victor Harbo Johnston in Aarhus, Denmark, and is the data controller for everything described on this page. Questions about your data, or requests to use your rights, go to info@techstorian.com.',
      ],
    },
    {
      heading: 'Visiting this website',
      paragraphs: [
        'The website sets no cookies and uses no analytics, tracking pixels or advertising. Fonts are served from this site, not from Google or another third party.',
        'The site is hosted by Netlify, Inc. (USA). To deliver pages and protect the site against abuse, Netlify processes your IP address, your browser’s user agent and the pages you request, and keeps them in server logs for a short period. We don’t use these logs to identify visitors. Legal basis: our legitimate interest in running a working, secure website (GDPR Art. 6(1)(f)).',
      ],
    },
    {
      heading: 'Writing to us',
      paragraphs: [
        'If you email us, we receive your email address, your name if you give it, and what you write. We use it only to answer you. Our email is hosted by Proton AG in Switzerland. Legal basis: our legitimate interest in answering you, or the contract between us if your question is about a purchase (Art. 6(1)(f) and (b)).',
      ],
    },
    {
      heading: 'Buying Close Reader',
      paragraphs: paddle
        ? [
            'Close Reader is sold through Paddle (Paddle.com), our reseller and merchant of record. Paddle takes your payment, issues your invoice and handles sales tax, and processes your payment details and address under its own privacy policy. We never see your card or bank details. Paddle’s checkout is only loaded from Paddle’s servers when you click Buy.',
            'After a purchase, Paddle tells us your email address, your name if you gave it, the order number and what you bought. We use this to:',
          ]
        : [
            'Payment is handled by Buy Me a Coffee and its payment providers, such as Stripe and PayPal. They process your payment details under their own privacy policies; we never see your card or bank details.',
            'After a purchase, Buy Me a Coffee sends us your name, your email address, the order number and what you bought. We use this to:',
          ],
      list: [
        'create your license key, which contains your email address and order number in signed form',
        'email the key to you (sent through Proton Mail), with a link to download Close Reader. The download page sends the key to our download server, just as Close Reader does for updates (see below)',
        'keep a record of the order, so we can send the key again if you lose it, check the key when you download an update, and withdraw it if you are refunded',
        'keep the accounting records Danish law requires',
      ],
    },
    {
      heading: 'Where orders are kept',
      paragraphs: [
        'Order records (email address, name, order and transaction numbers, license key and dates) are stored with Netlify. Legal basis: the contract with you (Art. 6(1)(b)), and our legal obligation to keep accounts (Art. 6(1)(c)).',
      ],
    },
    {
      heading: 'Using Close Reader',
      paragraphs: [
        'Your notes, sources and projects stay on your computer, in files you control. We never receive them. Close Reader has no account, no telemetry and no usage statistics. It connects to the internet only for these things:',
      ],
      list: [
        'Checking for updates. At most once a day, and when you check by hand, Close Reader fetches a small public file from techstorian.com that names the latest version. Netlify sees your IP address and the app’s version number. Nothing about you or your notes is sent, not even your license key. To turn this off, choose Check for updates… (in the Close Reader menu on a Mac, under Help on Windows and Linux) and untick “Check for updates automatically”.',
        'Downloading an update, when you choose to. Close Reader sends your license key (with your email address and order number), the app version, your operating system and processor type to our download server, which checks that the key is valid and hasn’t been withdrawn. The file itself is then downloaded from GitHub, Inc. (USA), which sees your IP address but not your license key.',
        'Zotero. If you use the Zotero features, Close Reader talks only to the Zotero program on your own computer. Nothing leaves your computer.',
      ],
    },
    {
      heading: 'Who else handles your data',
      paragraphs: [
        'We use these services to run the website and the shop. Each processes data only as needed for that job. We don’t sell personal data or share it for advertising.',
      ],
      list: [
        'Netlify, Inc. (USA): hosting the website, the download server and order records',
        'Proton AG (Switzerland): email, including license emails',
        'GitHub, Inc. (USA): delivering update files',
        paddle
          ? 'Paddle (Paddle.com): selling Close Reader, taking payments, invoices and sales tax. Paddle is responsible for the payment data it processes.'
          : 'Buy Me a Coffee and its payment providers: taking payments. They are responsible for the payment data they process.',
      ],
    },
    {
      heading: 'Transfers outside the EU',
      paragraphs: [
        'Switzerland is recognised by the European Commission as giving adequate protection to personal data. Transfers to Netlify and GitHub in the USA rely on the EU–US Data Privacy Framework or on the European Commission’s standard contractual clauses.',
      ],
    },
    {
      heading: 'How long we keep it',
      list: [
        'Server logs: a short period, as set by Netlify.',
        'Emails: until your question is dealt with. Emails about a purchase are kept with the order.',
        'Order records and license keys: for as long as the license gives you updates, because we need them to send a lost key again and to check downloads. If you ask us to delete yours, we can no longer resend the key or deliver updates.',
        'Accounting records: five years after the end of the financial year, as the Danish Bookkeeping Act requires, even if you ask for deletion.',
      ],
    },
    {
      heading: 'Your rights',
      paragraphs: [
        'You can ask to see the personal data we hold about you, have it corrected or deleted, restrict how we use it, object to processing based on our legitimate interest, and receive your data in a portable format. Write to info@techstorian.com; we answer within a month.',
        'If you think we handle your data wrongly, you can complain to the Danish Data Protection Agency (Datatilsynet), Carl Jacobsens Vej 35, 2500 Valby, Denmark, or to the data protection authority where you live.',
      ],
      links: [{ label: 'datatilsynet.dk', href: 'https://www.datatilsynet.dk/' }],
    },
    {
      heading: 'Changes',
      paragraphs: [
        'If what we do with your data changes, we update this page and the date at the top.',
      ],
    },
  ],
}

export const refundPolicy: LegalDoc = {
  title: 'Refund policy',
  eyebrow: 'Legal · Refunds',
  updated: '30 November 2026',
  intro:
    'If Close Reader isn’t right for you, you get your money back. This policy covers every purchase of Close Reader from techstorian.',
  sections: [
    {
      heading: '14 days, no questions asked',
      paragraphs: [
        'For 14 days after you buy Close Reader, you can ask for a full refund for any reason. You don’t have to explain why.',
      ],
    },
    {
      heading: 'How to ask',
      paragraphs: [
        'Email info@techstorian.com from the address you bought with, or tell us that address. The order number from your receipt or license email helps, but isn’t required. We usually answer within two working days.',
        ...(paddle
          ? ['You can also ask Paddle, our reseller, directly: use the link in the receipt Paddle emailed you, or go to paddle.net.']
          : []),
      ],
    },
    {
      heading: 'How the money comes back',
      paragraphs: [
        paddle
          ? 'The full price, including any VAT or sales tax, is refunded by Paddle to the card or account you paid with. Depending on your bank or card provider, it usually shows up within 5 to 10 working days.'
          : 'We refund the full price through Buy Me a Coffee, to the card or account you paid with. Depending on your bank or card provider, it usually shows up within 5 to 10 working days.',
      ],
    },
    {
      heading: 'What happens to your license',
      paragraphs: [
        'After a refund, your license key is withdrawn and can no longer download updates. Please delete Close Reader from your computer.',
        'Your notes are yours either way. Your .crproj project files stay on your computer, and you can export your notes to CSV or Markdown before you remove the app.',
      ],
    },
    {
      heading: 'Bought it twice?',
      paragraphs: [
        'If you bought Close Reader more than once by mistake, we refund the extra purchases whenever you notice.',
      ],
    },
    {
      heading: 'After 14 days',
      paragraphs: [
        'If Close Reader doesn’t work as described, or stops working on a system it supports, write to us. If we can’t fix it within a reasonable time, you get a refund after the 14 days too.',
      ],
    },
    {
      heading: 'Your rights under the law',
      paragraphs: [
        'This policy adds to your rights under EU and Danish consumer law and doesn’t limit them. As an EU consumer you have 14 days to withdraw from an online purchase. The refund above gives you at least that, and we don’t ask you to give it up when you download Close Reader.',
      ],
    },
  ],
}

export const termsAndConditions: LegalDoc = {
  title: 'Terms and conditions',
  eyebrow: 'Legal · Terms',
  updated: '30 November 2026',
  intro:
    'The terms for buying and using Close Reader. They are written to be read: what you get when you buy it, what you can do with it, and what happens if something goes wrong.',
  sections: [
    {
      heading: 'Who we are',
      paragraphs: [
        'Close Reader is made and sold by Victor Harbo Johnston, trading as techstorian, Aarhus, Denmark (“we”, “us”). You can reach us at info@techstorian.com. These terms apply to every purchase and every use of Close Reader. Our privacy policy and refund policy are part of them.',
      ],
    },
    {
      heading: 'Buying Close Reader',
      paragraphs: paddle
        ? [
            'Our order process is conducted by our online reseller Paddle.com. Paddle.com is the merchant of record for all our orders: it sells Close Reader to you, takes your payment, issues your invoice and handles VAT and sales tax. Paddle’s buyer terms apply to the payment. Questions about Close Reader itself go to us.',
            'The price is shown on our website. VAT or sales tax for your country is calculated and shown at checkout before you pay.',
            'Your license key and a link to download Close Reader are emailed to you straight after payment. The contract is made when the purchase is confirmed.',
          ]
        : [
            'You pay through Buy Me a Coffee, which takes the payment for us. The price is shown on our website and at checkout before you pay.',
            'The download and your license key are emailed to you straight after payment. The contract is made when the purchase is confirmed.',
          ],
    },
    {
      heading: 'Your license',
      paragraphs: [
        'When you buy Close Reader, you get a personal license to install and use it for as long as you like, for your own work, including paid and academic work. You may install it on all the computers you use yourself.',
        'One license is for one person. If several people will use Close Reader, for example in a research group, buy one license for each of them, or write to us about a group license.',
        'Close Reader is licensed to you, not sold: we keep the copyright in the software.',
      ],
    },
    {
      heading: 'Updates',
      paragraphs: [
        'Your license key gives you every update of Close Reader we release, at no extra cost. Close Reader offers to download them for you.',
        'If we ever stop developing Close Reader, you keep the right to use the versions you have. Close Reader doesn’t need our servers to run, so it keeps working.',
        'We aim to keep Close Reader working on new versions of the operating systems it supports, but we can’t promise it for every future system. The current system requirements are on our website. This doesn’t affect your legal right to the updates needed to keep Close Reader working as described.',
      ],
    },
    {
      heading: 'What you may not do',
      list: [
        'share or publish your license key, or let people outside your license use it',
        'sell, rent out, lend or give away copies of Close Reader',
        'remove or change the copyright or license notices in it',
        'decompile or reverse engineer it, except where the law or the license of an included open-source component allows it',
      ],
    },
    {
      heading: 'When the license ends',
      paragraphs: [
        'Your license ends if your purchase is refunded. If you seriously break these terms, for example by publishing your key, we may withdraw the key. Either way, please delete Close Reader from your computer. Your project files stay yours.',
      ],
    },
    {
      heading: 'Open-source components',
      paragraphs: [
        'Close Reader includes open-source software, such as Qt for Python (PySide6, under the GNU LGPL) and the Newsreader and IBM Plex Mono fonts (under the SIL Open Font License). Each is covered by its own license. Nothing in these terms limits the rights those licenses give you.',
      ],
    },
    {
      heading: 'Your notes',
      paragraphs: [
        'Your notes, sources and projects are yours. They are stored on your computer, in files you control, and we have no access to them. You can export them to CSV or Markdown at any time.',
        'Close Reader keeps backups of your projects, but please also keep your own backups of work that matters to you, as you would for any file.',
      ],
    },
    {
      heading: 'Refunds',
      paragraphs: [
        'Refunds are covered by our refund policy.',
      ],
      links: [{ label: 'Refund policy', href: '/refunds/' }],
    },
    {
      heading: 'If something goes wrong',
      paragraphs: [
        'If you buy as a consumer, you have the rights EU and Danish consumer law give you. If Close Reader doesn’t work as described, we will fix it. If we can’t within a reasonable time, you are entitled to a price reduction or a refund.',
        'We are not liable for losses we could not reasonably have foreseen when you bought Close Reader. If you buy for a business or institution, our total liability is limited to the price you paid, and we are not liable for indirect losses such as lost profits.',
        'Nothing in these terms limits liability that can’t be limited by law, including for intent or gross negligence, for death or personal injury, or under product liability law.',
      ],
    },
    {
      heading: 'Changes to these terms',
      paragraphs: [
        'We may update these terms for future purchases. The terms that applied when you bought Close Reader keep applying to that purchase, unless a change is only in your favour.',
      ],
    },
    {
      heading: 'Law and disputes',
      paragraphs: [
        'These terms are governed by Danish law. If you are a consumer, you also keep the protection of the mandatory consumer law of the country you live in.',
        'If you are unhappy, please write to us first; we would rather put it right. Consumers can also complain to the Danish Complaint Resolution Centre (Nævnenes Hus), Toldboden 2, 8800 Viborg, Denmark. Consumers in other EU countries can get free help from the European Consumer Centre in their country.',
      ],
      links: [{ label: 'naevneneshus.dk', href: 'https://naevneneshus.dk/' }],
    },
  ],
}
