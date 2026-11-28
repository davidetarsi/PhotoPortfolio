/**
 * The technologies of a project, in one of the three forms the pages use:
 * `list` (ul/li), `tags` (a span of spans) or `inline` (one line joined by " · ").
 * Renders nothing when there are none.
 */
export function TechnologyList({ technologies, variant = 'list', className, label }) {
  const items = Array.isArray(technologies) ? technologies : [];
  if (items.length === 0) return null;
  if (variant === 'inline') return <span className={className}>{items.join(' · ')}</span>;
  if (variant === 'tags') {
    return (
      <span className={className} aria-label={label}>
        {items.map(item => (
          <span key={item}>{item}</span>
        ))}
      </span>
    );
  }
  return (
    <ul className={className} aria-label={label}>
      {items.map(item => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
