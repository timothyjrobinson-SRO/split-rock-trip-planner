/** "A new version of the planner is ready · Reload" (v0.200, see lib/appUpdate.ts). */
import { applyUpdate, useUpdateReady } from '../lib/appUpdate';

export function UpdateBar() {
  const ready = useUpdateReady();
  if (!ready) return null;
  return (
    <div className="update-bar" role="status">
      <span>A new version of the planner is ready.</span>
      <button type="button" className="update-bar-btn" onClick={applyUpdate}>Reload</button>
    </div>
  );
}
