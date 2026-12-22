// Loading placeholders in the shape of the real content. They keep its space, so
// nothing jumps when the data arrives. Screen readers hear only the label.
//   <Loading>      one part of a page, around one of the shapes below
//   …PageSkeleton  a whole page: also shown while the page's own code is loading
import './Skeleton.css';

const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i));

// size = the text or control it stands in for: text, meta, title, heading, link, button, input, badge
const Bar = ({ size = 'text', width = '60%' }) => <span className={`skeleton-bar skeleton-${size}`} style={{ width }} />;

export function Loading({ label, children }) {
  return (
    <div role="status">
      <span className="visually-hidden">{label}</span>
      <div className="skeleton" aria-hidden="true">{children}</div>
    </div>
  );
}

/* ---- Shapes ---- */

// My requests and the maker's inbox: title, details, status badge
export const ListShape = () => (
  <div className="list">
    {times(5, (i) => (
      <div key={i} className="card list-item">
        <div className="list-main"><Bar size="link" width="55%" /><Bar size="meta" width="85%" /></div>
        <Bar size="badge" width="130px" />
      </div>
    ))}
  </div>
);

const DetailsShape = ({ items }) => (
  <div className="details">
    {times(items, (i) => <div key={i}><Bar size="meta" width="45%" /><Bar width="70%" /></div>)}
  </div>
);

const PhotosShape = ({ count, small }) => (
  <div className={`photo-grid${small ? ' photo-grid-small' : ''}`}>
    {times(count, (i) => <span key={i} className="skeleton-bar skeleton-photo" />)}
  </div>
);

export const ClaimsShape = () => (
  <div className="list">
    {times(2, (i) => (
      <div key={i} className="card">
        <Bar size="link" width="60%" />
        <DetailsShape items={8} />
        <div className="card-actions"><Bar size="button" width="114px" /><Bar size="button" width="96px" /></div>
      </div>
    ))}
  </div>
);

export const MakersShape = () => (
  <div className="list">
    {times(3, (i) => (
      <div key={i} className="card">
        <Bar size="link" width="60%" />
        <Bar size="meta" width="85%" />
        <div className="criteria">{times(4, (k) => <Bar key={k} size="badge" width="100%" />)}</div>
        <PhotosShape count={2} small />
      </div>
    ))}
  </div>
);

// The makers to choose from in the request form
export const MakerChoicesShape = ({ rows }) => (
  <div className="maker-choices">
    {times(rows, (i) => <div key={i} className="maker-choice"><div className="skeleton-grow"><Bar width="60%" /><Bar size="meta" width="80%" /></div></div>)}
  </div>
);

export const TextCardShape = () => <div className="card"><Bar width="95%" /><Bar width="80%" /><Bar size="meta" width="90%" /></div>;

const FormShape = ({ fields }) => (
  <div className="card form">
    {times(fields, (i) => <div key={i}><Bar size="meta" width="35%" /><Bar size="input" width="100%" /></div>)}
    <Bar size="button" width="160px" />
  </div>
);

/* ---- Whole pages ---- */

function Page({ label, width = '', children }) {
  return (
    <section className={`page skeleton-page container ${width}`}>
      <Loading label={label}>{children}</Loading>
    </section>
  );
}
const Title = () => <div className="page-head"><Bar size="title" width="55%" /></div>;

export const ListPageSkeleton = ({ label = 'Loading your requests…' }) => <Page label={label}><Title /><ListShape /></Page>;
export const ClaimsPageSkeleton = ({ label = 'Loading claims…' }) => <Page label={label}><Title /><ClaimsShape /></Page>;
export const MakersPageSkeleton = ({ label = 'Loading makers…' }) => <Page label={label}><Title /><MakersShape /></Page>;

// The architect's request and the maker's request
export const RequestPageSkeleton = ({ label = 'Loading the request…' }) => (
  <Page label={label}><Bar size="link" width="180px" /><Title /><div className="card"><Bar width="50%" /><Bar size="title" width="30%" /><Bar width="65%" /><Bar size="button" width="180px" /></div><div className="card"><DetailsShape items={7} /></div></Page>
);
export const CompanyPageSkeleton = ({ label = 'Loading the company…' }) => (
  <Page label={label}><Title /><Bar width="70%" /><div className="card"><DetailsShape items={7} /></div><PhotosShape count={3} /></Page>
);
// My listing, My plan, New request (medium); sign-in, sign-up and claim (narrow)
export const FormPageSkeleton = ({ label = 'Loading…', width = 'page-medium', fields = 6 }) => (
  <Page label={label} width={width}><Title /><FormShape fields={fields} /></Page>
);
export const AccountPageSkeleton = ({ label }) => <FormPageSkeleton label={label} width="page-narrow" fields={2} />;
export const PlanPageSkeleton = ({ label = 'Loading your plan…' }) => (
  <Page label={label} width="page-medium"><Title /><TextCardShape /><TextCardShape /><FormShape fields={2} /></Page>
);
