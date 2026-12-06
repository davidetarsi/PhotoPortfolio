export function SelectionButton({
  selected = false,
  controls,
  onSelect,
  onClick,
  disabled = false,
  className = '',
  children,
  ...buttonProps
}) {
  return (
    <button
      {...buttonProps}
      type="button"
      className={`personal-selection ${className}`.trim()}
      aria-pressed={selected}
      aria-controls={controls}
      disabled={disabled}
      onClick={event => {
        onSelect?.(event);
        onClick?.(event);
      }}
    >
      {children}
    </button>
  );
}
