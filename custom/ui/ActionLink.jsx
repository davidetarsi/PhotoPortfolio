export function ActionLink({ href, variant = 'secondary', className = '', children, ...anchorProps }) {
  const variantClass = `personal-action--${variant}`;
  return (
    <a href={href} className={`personal-action ${variantClass} ${className}`.trim()} {...anchorProps}>
      {children}
    </a>
  );
}
