export function PageSkeleton() {
  return (
    <div className="ux-skeleton" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading HomeHelp Spin &amp; Win</span>
      <div className="ux-skel-partnership" aria-hidden="true">
        <div className="ux-skel ux-skel-logo" />
        <div className="ux-skel ux-skel-logo ux-skel-logo-wide" />
      </div>
      <div className="ux-skel ux-skel-title" />
      <div className="ux-skel ux-skel-subtitle" />
      <div className="ux-skel ux-skel-wheel" />
      <div className="ux-skel ux-skel-cta" />
      <div className="ux-skel-footer">
        <div className="ux-skel ux-skel-link" />
        <div className="ux-skel ux-skel-link" />
        <div className="ux-skel ux-skel-link" />
        <div className="ux-skel ux-skel-link" />
      </div>
      <div className="ux-skel ux-skel-copy" />
    </div>
  );
}
