/**
 * Responsive 4-corner paper-cut kumo backdrop that keeps all corner clouds
 * framed cleanly without harsh side cropping on 100%, 50% split, and mobile viewports.
 */
export function KumoBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      <div className="kumo-corner kumo-corner-tl" />
      <div className="kumo-corner kumo-corner-tr" />
      <div className="kumo-corner kumo-corner-bl" />
      <div className="kumo-corner kumo-corner-br" />
      <div className="absolute inset-0 bg-[var(--vk-color-surface)]/30" />
    </div>
  );
}
