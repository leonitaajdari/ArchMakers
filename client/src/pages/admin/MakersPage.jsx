// The admin grants or removes the Verified approval (docs/flow-3.md, step 4b).
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import { useApiData } from '../../hooks/useApiData.js';
import CriteriaList from '../../components/makers/CriteriaList.jsx';
import { EmptyState, ErrorState, Notice } from '../../components/ui/States.jsx';
import { Loading, MakersShape } from '../../components/ui/Skeleton.jsx';

function statusText(maker, allMet) {
  if (maker.verified) return 'Shows the Verified badge.';
  if (maker.approved) return 'Approved, but the badge is hidden until all four criteria are met again.';
  return allMet ? 'Do the photos show real architecture work?' : "This listing doesn't meet all four criteria yet.";
}

export default function MakersPage() {
  const { loading, error, data, reload } = useApiData('/api/admin/makers');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null); // { kind, text }

  async function setVerified(maker, verified) {
    setBusyId(maker.id);
    setNotice(null);
    try {
      await api(`/api/admin/makers/${maker.id}/verified`, { method: 'PUT', json: { verified } });
      setNotice({ kind: 'info', text: `${verified ? 'Verified' : 'Approval removed'}: ${maker.name}.` });
    } catch (err) {
      setNotice({ kind: 'error', text: `${maker.name}: ${err.message}` }); // e.g. a photo was deleted meanwhile
    }
    await reload();
    setBusyId(null);
  }

  return (
    <section className="page container">
      <h1 className="page-title">Makers</h1>
      <p className="page-intro">Approve a listing for the Verified badge when its photos show real architecture work.</p>
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      {loading && !data && <Loading label="Loading makers…"><MakersShape /></Loading>}
      {error && <ErrorState error={error} title="The makers could not load" onRetry={reload} />}
      {data?.makers.length === 0 && <EmptyState title="No claimed listings yet">Listings appear here after you approve a claim.</EmptyState>}
      {data?.makers.length > 0 && (
        <ul className="list appear">
          {data.makers.map((maker) => {
            const allMet = Object.values(maker.criteria).every(Boolean);
            return (
              <li key={maker.id} className="card">
                <h2 className="card-title"><Link to={`/makers/${maker.slug}`}>{maker.name}</Link></h2>
                <p className="list-meta">{maker.city} · {statusText(maker, allMet)}</p>
                <CriteriaList criteria={maker.criteria} />
                {maker.photos.length === 0 ? (
                  <p className="muted">No photos yet.</p>
                ) : (
                  <ul className="photo-grid photo-grid-small">
                    {maker.photos.map((photo, i) => (
                      <li key={photo.id}>
                        <img src={`/api/makers/${maker.slug}/photos/${photo.id}`} alt={photo.caption ?? `Photo ${i + 1} of ${maker.name}`} width="800" height="600" loading="lazy" decoding="async" />
                      </li>
                    ))}
                  </ul>
                )}
                {(maker.approved || allMet) && (
                  <div className="card-actions">
                    <button
                      type="button"
                      className={`button ${maker.approved ? 'button-secondary' : 'button-primary'}`}
                      onClick={() => setVerified(maker, !maker.approved)}
                      disabled={busyId !== null}
                    >
                      {busyId === maker.id ? 'Saving…' : maker.approved ? 'Remove approval' : 'Grant Verified'}
                      <span className="visually-hidden"> {maker.name}</span>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
