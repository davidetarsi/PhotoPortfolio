import '/src/api/base.css';
import './contact.css';
// The thanks after sending is written by hand, as the album titles on the chart.
import '@fontsource/caveat/700.css';
import { createContactForm, siteConfig, startPage, texts } from '/src/api/index.js';
import { loadSiteContext } from '../site-context.js';
import { mountContactPage, startContactPage } from './contact-page.js';

const owner = startPage('contact');
await startContactPage({
  owner,
  mount: () =>
    mountContactPage({
      root: document.getElementById('contact-root'),
      win: window,
      referrer: document.referrer,
      texts,
      siteConfig,
      context: loadSiteContext,
      createForm: createContactForm,
    }),
});
