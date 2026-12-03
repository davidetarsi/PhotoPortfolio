import '/src/api/base.css';
import './contact.css';
import { createContactForm, siteConfig, startPage, texts } from '/src/api/index.js';
import { loadSiteContext } from '../site-context.js';
import { mountContactPage } from './contact-page.js';

const owner = startPage('contact');
const { site } = await mountContactPage({
  root: document.getElementById('contact-root'),
  win: window,
  referrer: document.referrer,
  texts,
  siteConfig,
  context: loadSiteContext,
  createForm: createContactForm,
});
if (!owner.destroyed) owner.ready({ site });
