// The three states every screen needs besides "has data" (CLAUDE.md, design rules).

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="state-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="state state-empty">
      <h2 className="state-title">{title}</h2>
      {children && <p className="state-text">{children}</p>}
      {action}
    </div>
  );
}

// error: an ApiError (or anything with .message). onRetry shows a "Try again" button.
// level={1} when the error replaces the whole page, so the page still has one h1.
export function ErrorState({ error, title = 'This page could not load', onRetry, level = 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <div className="state state-error" role="alert">
      <Heading className="state-title">{title}</Heading>
      <p className="state-text">{error?.message ?? 'Something went wrong. Please try again.'}</p>
      {onRetry && (
        <button type="button" className="button button-secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

// A message box above a form or list: kind = 'error' | 'info'
export function Notice({ kind = 'info', children }) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
