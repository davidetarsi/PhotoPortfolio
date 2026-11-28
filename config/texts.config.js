// Interface copy: the template's Italian preset (config/texts.it.js) with this site's
// changes on top. Keys added by the template arrive with every sync; only the lines
// below are ours. The dashboard can still override the editable keys (site.texts).
import { texts as it } from './texts.it.js';

const texts = structuredClone(it);

texts.about.heading = 'About';
texts.nav.aboutLabel = 'About';

export { texts };
