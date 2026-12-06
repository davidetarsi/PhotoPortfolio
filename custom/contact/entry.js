import '/src/api/base.css';
import './contact.css';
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
