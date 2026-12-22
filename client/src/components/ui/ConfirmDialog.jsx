// Asks before an action that can't be undone. <dialog> with showModal() keeps
// keyboard focus inside and closes on Escape. `open` false = not shown.
import { useEffect, useId, useRef } from 'react';
import { Notice } from './States.jsx';

export default function ConfirmDialog({ open, title, children, confirmLabel, busyLabel, busy, error, onConfirm, onCancel }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId} onClose={onCancel}>
      {open && (
        <div className="dialog-body">
          <h2 id={titleId} className="card-title">{title}</h2>
          {children}
          {error && <Notice kind="error">{error}</Notice>}
          <div className="dialog-actions">
            <button type="button" className="button button-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
            <button type="button" className="button button-primary" onClick={onConfirm} disabled={busy}>{busy ? busyLabel : confirmLabel}</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
