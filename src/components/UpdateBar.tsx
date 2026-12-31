/** "A new version of the planner is ready · Reload" (v0.200, see lib/appUpdate.ts). */
import { applyUpdate, useUpdateReady } from '../lib/appUpdate';

export function UpdateBar() {
  const ready = useUpdateReady();
  if (!ready) return null;
  return (
    <div className="update-bar" role="status">
      <span className="ub-long">A new version of the planner is ready.</span><span className="ub-short">New version ready</span>
      <button type="button" className="update-bar-btn" onClick={applyUpdate}>Reload</button>
    </div>
  );
}
