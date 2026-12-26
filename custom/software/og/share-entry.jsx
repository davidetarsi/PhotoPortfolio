import '/theme/tokens.css';
import '/theme/fonts.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { siteConfig } from '/src/api/index.js';
import { personalTexts } from '../../texts.it.js';
import { ShareCard } from './ShareCard.jsx';

// The page scripts/og/share-image.js photographs: never built, never published.
function SharePage() {
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);
  return (
    <ShareCard
      name={siteConfig.name}
      eyebrow={personalTexts.software.board.eyebrow}
      chip={personalTexts.nav.software}
      fontsReady={fontsReady}
    />
  );
}

createRoot(document.getElementById('share-root')).render(<SharePage />);
