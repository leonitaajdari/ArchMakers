import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <section className="page container page-narrow">
      <div className="state">
        <h1 className="state-title">Page not found</h1>
        <p className="state-text">This address doesn't exist on ArchMakers.</p>
        <Link className="button button-secondary" to="/">
          Go to the home page
        </Link>
      </div>
    </section>
  );
}
