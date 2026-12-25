import { useCollection } from '/src/dashboard/extension.js';
import { software } from '../data/collection.js';
import { t } from './texts.it.js';
import './software-dashboard.css';

/**
 * Gives a screen the software document once it is read. Until then there is nothing to show,
 * and when it cannot be read nothing to edit: saving would replace every project.
 * @param {{children: (doc: object, setDoc: Function) => any}} props
 */
export function WithSoftware({ children }) {
  const { doc, setDoc, isError } = useCollection(software.name);
  if (doc) return children(doc, setDoc);
  return isError ? (
    <p className="dash-form__error" role="alert">
      {t.loadError}
    </p>
  ) : null;
}
