// Interface copy: the template's Italian preset (config/texts.it.js) with this site's
// changes on top. Keys added by the template arrive with every sync; only the lines
// below are ours. The dashboard can still override the editable keys (site.texts).
import { texts as it } from './texts.it.js';

const texts = structuredClone(it);

texts.about.heading = 'About';
texts.nav.aboutLabel = 'About';

Object.assign(texts.about.form, {
  challengeErrorMessage: 'Verifica anti-spam non riuscita. Ricarica la pagina e riprova.',
  challengeExpiredMessage: 'Verifica anti-spam scaduta. Attendi un istante e riprova.',
  // Under each field, from the same rules the Worker applies (src/shared/contact-rules.js).
  fieldErrors: {
    required: 'Campo obbligatorio.',
    tooLong: 'Testo troppo lungo.',
    invalidEmail: 'Inserisci un indirizzo email valido, ad esempio nome@dominio.it.',
  },
});

export { texts };
