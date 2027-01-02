import './lib/install';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import '@fontsource/noto-emoji/400.css';
import './styles.css';
import './design.css';
import App from './App';
import { defaultsStore } from './lib/defaults';
import { loadLocalFiles } from './lib/offlineFiles';
import { startUpdates } from './lib/appUpdate';
import { applyTheme } from './lib/theme';
import { openAppLinksHere } from './lib/appLinks';

// New versions arrive within a minute or so of being published (v0.200).
startUpdates();
// SRO's colours, in light or dark as the person chose (v0.202), before anything draws.
applyTheme(null);

// Links to planner pages that people paste open in the planner itself (v0.204.6).
openAppLinksHere();

// Start fetching the app's default lists (v0.104) so new trips start from the latest ones.
defaultsStore();

// Files saved for offline (v0.83) are looked up before the first paint, so pictures show from the device straight away.
const start = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
Promise.race([loadLocalFiles(), new Promise((r) => setTimeout(r, 1500))]).finally(start);
