// The public company page (docs/flow-2.md, step 1). Anyone can open it.
import { Link, useParams } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useApiData } from '../hooks/useApiData.js';
import ClaimAgainButton from '../components/makers/ClaimAgainButton.jsx';
import { ErrorState } from '../components/ui/States.jsx';
import { CompanyPageSkeleton } from '../components/ui/Skeleton.jsx';
import { CATEGORY_LABELS, formatEuro, LANGUAGE_LABELS, PRICE_LEVEL_LABELS, rateLabel, scaleRange } from '../utils/format.js';

function Detail({ label, children, wide }) {
  return (
    <div className={wide ? 'details-wide' : undefined}>
      <dt>{label}</dt>
      <dd>{children || <span className="muted">Not given</span>}</dd>
    </div>
  );
}

// Who may claim: visitors, and makers without a listing. Others see only the mark.
function Unclaimed({ slug, user }) {
  return (
    <div className="card card-accent">
      <h2 className="card-title">Unclaimed: is this your company?</h2>
      {!user && (
        <>
          <p>Claim this listing to add your materials, scales and photos, and to receive quote requests from architects.</p>
          <p>
            <Link className="button button-primary" to={`/makers/${slug}/claim`}>Claim this listing</Link>
          </p>
        </>
      )}
      {user?.role === 'maker' && !user.maker && <ClaimAgainButton slug={slug} />}
      {user && (user.role !== 'maker' || user.maker) && <p className="muted">This company hasn't claimed its listing yet.</p>}
    </div>
  );
}

export default function MakerPage() {
  const { slug } = useParams();
  const { user, status } = useAuth();
  const { loading, error, data, reload } = useApiData(`/api/makers/${encodeURIComponent(slug)}`);

  if (loading || status === 'loading') return <CompanyPageSkeleton />;
  if (error) {
    const missing = error.status === 404;
    return (
      <section className="page container page-narrow">
        <ErrorState
          error={missing ? { message: "This company isn't listed on ArchMakers." } : error}
          title={missing ? 'Company not found' : 'This company could not load'}
          onRetry={missing ? undefined : reload}
          level={1}
        />
      </section>
    );
  }

  const { maker } = data;
  const claimed = maker.status === 'claimed';
  return (
    <section className="page container appear">
      <div className="page-head">
        <h1 className="page-title">{maker.name}</h1>
        {maker.verified && <span className="badge badge-strong">Verified</span>}
      </div>
      <p className="page-intro">
        {maker.city}
        {claimed && ` · ${rateLabel(maker.responseRate)}`}
      </p>

      {!claimed && <Unclaimed slug={maker.slug} user={user} />}

      <div className="card">
        {maker.description && <p className="maker-description pre-wrap">{maker.description}</p>}
        <dl className="details">
          <Detail label="Services">{maker.categories.map((c) => CATEGORY_LABELS[c]).join(', ')}</Detail>
          {claimed && (
            <>
              <Detail label="Scales">{scaleRange(maker)}</Detail>
              <Detail label="Typical lead time">{maker.leadTimeDays && `${maker.leadTimeDays} day${maker.leadTimeDays > 1 ? 's' : ''}`}</Detail>
              <Detail label="Express">{maker.offersExpress ? 'Yes' : 'No'}</Detail>
              <Detail label="Price level">{PRICE_LEVEL_LABELS[maker.priceLevel]}</Detail>
              <Detail label="Minimum order">{maker.minOrderCents !== null && (maker.minOrderCents ? formatEuro(maker.minOrderCents) : 'None')}</Detail>
              <Detail label="Languages">{maker.languages.map((l) => LANGUAGE_LABELS[l]).join(', ')}</Detail>
              <Detail label="Materials" wide>{maker.materials.join(', ')}</Detail>
            </>
          )}
          <Detail label="Website" wide>{maker.website && <a href={maker.website} rel="noreferrer">{maker.website}</a>}</Detail>
        </dl>
      </div>

      {claimed && (
        <>
          <h2 className="section-heading">Photos</h2>
          {maker.photos.length === 0 ? (
            <p className="muted">No photos yet.</p>
          ) : (
            <ul className="photo-grid">
              {maker.photos.map((photo, i) => (
                <li key={photo.id}>
                  <img src={`/api/makers/${maker.slug}/photos/${photo.id}`} alt={photo.caption ?? `Model by ${maker.name}, photo ${i + 1}`} width="800" height="600" loading="lazy" decoding="async" />
                  {photo.caption && <p className="list-meta">{photo.caption}</p>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
