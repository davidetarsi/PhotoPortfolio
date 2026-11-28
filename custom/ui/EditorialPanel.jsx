export function EditorialPanel({ id, labelledBy, className = '', children, ...sectionProps }) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={`personal-editorial ${className}`.trim()}
      {...sectionProps}
    >
      {children}
    </section>
  );
}
