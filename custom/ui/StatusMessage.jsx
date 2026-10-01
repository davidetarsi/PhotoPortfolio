export function StatusMessage({ title, children, role = 'status', className = '', ...containerProps }) {
  return (
    <div role={role} className={`personal-status ${className}`.trim()} {...containerProps}>
      {title && <h2>{title}</h2>}
      {children}
    </div>
  );
}
