import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import {
  clearSensitivePortalSessionData,
  installAntiTrackingShield,
} from './utils/antiTracking';
import { CHRONUS_DENIED_MESSAGE } from './lib/trackingNetworkRules';
import './index.css';

const initialShield = installAntiTrackingShield();
if (!initialShield.protectionStatus.allowed) {
  clearSensitivePortalSessionData();
  document.title = CHRONUS_DENIED_MESSAGE;
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
