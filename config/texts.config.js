// Interface copy: the template's Italian preset (config/texts.it.js) with this site's
// changes on top. Keys added by the template arrive with every sync; only the lines
// below are ours. The dashboard can still override the editable keys (site.texts).
import { texts as it } from './texts.it.js';

const texts = structuredClone(it);

// The contact page (/contatti): a chart cartouche with the warm tone Davide chose.
texts.about.heading = 'Scrivimi';
texts.about.body =
  "Hai un'idea da propormi? Che sia un progetto, una collaborazione o una birra, ti risponderò il prima possibile (soprattutto se è per una birra).";
texts.about.form.namePlaceholder = 'Il tuo nome';
texts.about.form.emailPlaceholder = 'La tua email';
texts.about.form.subjectPlaceholder = 'Di cosa si tratta';
texts.about.form.messagePlaceholder = 'Il tuo messaggio';
texts.about.form.submitLabel = 'Spedisci';
texts.about.form.successMessage = 'Messaggio arrivato, grazie. Ti rispondo presto.';
texts.nav.aboutLabel = 'About';

export { texts };
