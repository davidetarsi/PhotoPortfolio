import { LIMITS } from '../data/collection.js';
import { Field } from './Field.jsx';
import { WithSoftware } from './WithSoftware.jsx';
import { t } from './texts.it.js';

const tooLong = text => (text.length > LIMITS.tagline ? t.tooLong(LIMITS.tagline) : null);

/** In the Site screen: the line under the name on the software board. */
export function SoftwareSitePanel() {
  return (
    <WithSoftware>
      {(doc, setDoc) => (
        <section className="swd-panel" aria-labelledby="swd-site">
          <h2 id="swd-site" className="dash-label">
            {t.site.group}
          </h2>
          <Field
            label={t.site.tagline}
            value={doc.tagline}
            parse={text => text.trim()}
            problem={tooLong}
            onSave={tagline => setDoc(prev => ({ ...prev, tagline }))}
          />
        </section>
      )}
    </WithSoftware>
  );
}
