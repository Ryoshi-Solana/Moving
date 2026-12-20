/**
 * Animated expand / collapse. The content stays mounted but is `inert` while
 * closed, so it cannot be focused or read by assistive tech, and the height
 * animates with a grid-row transition instead of measured pixels.
 */
export function Collapse({ open, children, id }: { open: boolean; children: React.ReactNode; id?: string }) {
  return (
    <div id={id} className="collapse" data-open={open} inert={!open} aria-hidden={!open}>
      <div className="collapse-inner">{children}</div>
    </div>
  );
}
