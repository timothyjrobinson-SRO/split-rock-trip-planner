import { useEffect, useState } from 'react';
import { canPrompt, isInstalled, isIos, promptInstall, subscribeInstall } from '../lib/install';
import { Dialog } from './m3';

/** "Install the app" on the start page (v0.58). Hidden when the planner is already running as an app. */
export function InstallApp() {
  const [, tick] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => subscribeInstall(() => tick((n) => n + 1)), []);
  if (isInstalled()) return null;
  const click = async () => { if (canPrompt()) await promptInstall(); else setHelp(true); };
  const ios = isIos();
  return (
    <>
      <button type="button" className="install-btn" onClick={click}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M5 20h14v-2H5v2zm7-18-5.5 5.5 1.4 1.4L11 5.8V16h2V5.8l3.1 3.1 1.4-1.4L12 2z" transform="rotate(180 12 12)" /></svg>
        <span>Install<span className="install-long"> the app</span></span>
      </button>
      <Dialog open={help} onClose={() => setHelp(false)} title="Install the Trip planner" footer={<button className="filled" onClick={() => setHelp(false)}>Got it</button>}>
        <p>Installed, the planner opens from its own icon, full screen, and works with no signal on the river.</p>
        {ios ? (
          <ol className="install-steps">
            <li>Open this page in <strong>Safari</strong>.</li>
            <li>Tap the <strong>Share</strong> button (the square with an arrow pointing up).</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
          </ol>
        ) : (
          <ol className="install-steps">
            <li><strong>Android (Chrome):</strong> tap the <strong>⋮</strong> menu, then <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
            <li><strong>Computer (Chrome or Edge):</strong> click the install icon at the right end of the address bar, or the <strong>⋮</strong> menu › <strong>Cast, save and share</strong> › <strong>Install page as app</strong>.</li>
            <li><strong>Firefox or Safari on a Mac:</strong> use Safari's <strong>File › Add to Dock</strong>; Firefox can't install apps, so open the page in Chrome or Edge.</li>
          </ol>
        )}
      </Dialog>
    </>
  );
}
