// The certificate page (`certificate/index.html`): where a shared certificate link lands. It loads
// only the certificate, never the lessons, the store or the editor.
import './ui/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startAnalytics } from './analytics';
import { CertificatePage } from './ui/certificate/CertificatePage';
import { firstScreenFonts } from './ui/fonts';
import { applyTheme, followSystemTheme, readTheme } from './ui/shell/theme';

applyTheme(readTheme());
followSystemTheme();

// Counts the visit by path only: the name and date in the hash never reach GoatCounter.
startAnalytics();

void firstScreenFonts().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <CertificatePage />
    </StrictMode>,
  );
});
