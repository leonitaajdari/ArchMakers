// A page whose code is downloaded only when someone opens it. Until it is here the
// page's skeleton is shown. preload() starts the download early (see RequireRole).
import { Component, lazy, Suspense } from 'react';
import { ErrorState } from './States.jsx';

// The code can fail to load: no connection, or a new version was published meanwhile.
// Without this the whole screen would go blank.
class PageErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="page container page-narrow">
        <ErrorState error={{ message: 'Check your connection and try again.' }} onRetry={() => window.location.reload()} level={1} />
      </section>
    );
  }
}

export function lazyPage(load, Skeleton) {
  const Page = lazy(load);
  const LazyPage = () => (
    <PageErrorBoundary>
      <Suspense fallback={<Skeleton />}>
        <Page />
      </Suspense>
    </PageErrorBoundary>
  );
  LazyPage.preload = () => load().catch(() => {}); // a failure shows up when the page is rendered
  LazyPage.Skeleton = Skeleton;
  return LazyPage;
}
