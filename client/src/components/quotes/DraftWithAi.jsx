// "Draft with AI" under the notes field (docs/integrations.md, rule 19).
// It only suggests: the notes change when the architect clicks "Use this draft",
// and nothing here can send the request.
import { useId, useRef, useState } from 'react';
import { api } from '../../api/client.js';

const UNAVAILABLE = 'AI drafting is unavailable right now. You can still edit and submit your request.';
const BROWSER_TIMEOUT_MS = 12_000; // the server stops after 8 seconds; this covers a server that never answers

// The only fields that leave the form for a draft. Not the file, the budget or the makers.
const pickFields = ({ notes, category, scale, deadline, delivery_method, material_colour, approximate_size }) => ({
  notes,
  category,
  scale: scale === '' ? '' : Number(scale),
  deadline,
  delivery_method,
  material_colour,
  approximate_size,
});

/**
 * @param {object} props
 * @param {object} props.values  the form fields
 * @param {(description: string) => void} props.onApply  puts the draft in the notes field
 * @param {(fields: Record<string, string>) => void} props.onFieldErrors  messages for fields to fix first
 */
export default function DraftWithAi({ values, onApply, onFieldErrors }) {
  const headingId = useId();
  const pending = useRef(false); // blocks a second click before React has redrawn
  const [status, setStatus] = useState('idle'); // idle | loading | ready | applied | error
  const [draft, setDraft] = useState(null); // { description, details, basedOn }
  const [error, setError] = useState(null);

  const fields = pickFields(values);
  const changedSince = status === 'ready' && draft.basedOn !== JSON.stringify(fields);

  async function requestDraft() {
    if (pending.current) return;
    if (values.notes.trim() === '') {
      onFieldErrors({ notes: 'Write a few rough notes first, then ask for a draft.' });
      return;
    }
    if (values.scale !== '' && !/^\d{1,5}$/.test(values.scale)) {
      onFieldErrors({ scale: 'Enter the scale as a number from 1 to 10000, e.g. 200 for 1:200.' });
      return;
    }

    pending.current = true;
    setStatus('loading');
    setDraft(null);
    setError(null);
    onFieldErrors({});
    try {
      const reply = await api('/api/requests/draft', {
        method: 'POST',
        json: fields,
        signal: AbortSignal.timeout(BROWSER_TIMEOUT_MS),
      });
      if (!reply?.draft) throw new Error('empty reply');
      setDraft({ ...reply.draft, basedOn: JSON.stringify(fields) });
      setStatus('ready');
    } catch (problem) {
      if (problem.fields) {
        onFieldErrors(problem.fields);
        setStatus('idle');
      } else {
        setError(problem.status === 401 ? problem.message : UNAVAILABLE);
        setStatus('error');
      }
    } finally {
      pending.current = false;
    }
  }

  function applyDraft() {
    onApply(draft.description);
    setStatus('applied');
  }

  const close = () => {
    setStatus('idle');
    setDraft(null);
  };

  const details = draft?.details ?? [];
  const loading = status === 'loading';

  return (
    <div className="draft">
      <div className="draft-actions">
        <button type="button" className="button button-secondary button-small" onClick={requestDraft} aria-disabled={loading}>
          Draft with AI
        </button>
        {/* Always on the page, so screen readers announce what changes inside */}
        <div className="draft-status" role="status">
          {loading && (
            <>
              <span className="state-spinner" aria-hidden="true" />
              Writing a draft… You can keep editing.
            </>
          )}
          {status === 'ready' && 'Draft ready to review.'}
          {status === 'applied' && 'Draft added to your notes. You can still edit it.'}
          {status === 'error' && error}
        </div>
        {status === 'error' && (
          <button type="button" className="link-button" onClick={requestDraft}>Try again</button>
        )}
      </div>
      <p className="field-hint">
        Sends your notes, type of model, scale, date, delivery, material and size to Claude, an AI model by Anthropic. Not your 3D file.
      </p>

      {status === 'ready' && (
        <section className="draft-panel" aria-labelledby={headingId}>
          <h2 className="draft-title" id={headingId}>Suggested notes</h2>
          {changedSince && (
            <p className="notice">You changed the form after asking for this draft, so it may not match. Check it before you use it.</p>
          )}
          <p className="pre-wrap">{draft.description}</p>
          <DetailsToConfirm details={details} />
          <p className="field-hint">Using the draft replaces your notes. No other field changes.</p>
          <div className="draft-actions">
            <button type="button" className="button button-secondary button-small" onClick={applyDraft}>Use this draft</button>
            <button type="button" className="link-button" onClick={close}>Discard</button>
          </div>
        </section>
      )}

      {/* Still useful after applying: these are the points to add by hand */}
      {status === 'applied' && details.length > 0 && (
        <div className="draft-panel">
          <DetailsToConfirm details={details} />
          <button type="button" className="link-button" onClick={close}>Hide</button>
        </div>
      )}
    </div>
  );
}

function DetailsToConfirm({ details }) {
  if (details.length === 0) return null;
  return (
    <div>
      <p className="field-label">Details to confirm</p>
      <ul className="draft-details">
        {details.map((detail, index) => (
          <li key={index}>{detail}</li>
        ))}
      </ul>
    </div>
  );
}
