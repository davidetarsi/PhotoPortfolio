import { CategoryMark } from '../CategoryMark.jsx';
import { personalTexts } from '../../texts.it.js';

const t = personalTexts.photography.catalog;

// All plus one link per category with albums. Links, so each filter has its own address
// and opens in a new tab like any other link.
export function CategoryFilters({ categories, active, hrefFor, onSelect }) {
  const filters = [{ slug: null, title: t.allCategories }, ...categories];
  return (
    <nav className="photo-atlas__filters" aria-label={t.filtersLabel}>
      <ul>
        {filters.map(category => (
          <li key={category.slug ?? ''}>
            <a
              className="photo-atlas__filter"
              href={hrefFor(category.slug)}
              aria-current={category.slug === active ? 'true' : undefined}
              onClick={event => onSelect(category.slug, event)}
            >
              {category.marker ? (
                <CategoryMark marker={category.marker} label={category.title} />
              ) : (
                category.title
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
