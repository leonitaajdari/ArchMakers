// One-click claim for a maker who already has an account but no listing
// (docs/flow-2.md, step 2, "Claiming again").
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../../api/client.js';
import { Notice } from '../ui/States.jsx';

export default function ClaimAgainButton({ slug }) {
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  async function claim() {
    setSending(true);
    setError(null);
    try {
      await api('/api/claims', { method: 'POST', json: { slug } });
      navigate('/maker/claim');
    } catch (err) {
      setError(err.message);
      setSending(false);
    }
  }

  return (
    <>
      {error && <Notice kind="error">{error}</Notice>}
      <button type="button" className="button button-primary" onClick={claim} disabled={sending}>
        {sending ? 'Sending your claim…' : 'Claim this listing'}
      </button>
    </>
  );
}
