export default function AppLoading() {
  return (
    <div className="loading-wrap">
      <div className="page-header">
        <div>
          <div className="skeleton-line sm" />
          <div className="skeleton-line lg" />
          <div className="skeleton-line xl" />
        </div>
      </div>
      <div className="card mb-3"><div className="card-body"><div className="skeleton-block" /></div></div>
      <div className="metric-grid mb-3">
        {[0, 1, 2, 3].map((item) => <div className="metric-tile" key={item}><div className="skeleton-line sm" /><div className="skeleton-line value" /></div>)}
      </div>
      <div className="card"><div className="card-body"><div className="skeleton-block" /></div></div>
    </div>
  );
}
