import '/theme/tokens.css';
import '/theme/fonts.css';
import '../photo-atlas.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { siteConfig } from '/src/api/index.js';
import { personalTexts } from '../../texts.it.js';
import { useAtlasGeometry } from '../geo/useAtlasGeometry.js';
import { ShareCard } from './ShareCard.jsx';

// The page scripts/og/share-image.js photographs: never built, never published.
function SharePage() {
  const { geometry } = useAtlasGeometry();
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);
  return (
    <ShareCard
      geometry={geometry}
      site={{ name: siteConfig.name, bio: siteConfig.bio }}
      eyebrow={personalTexts.photography.atlas.eyebrow}
      fontsReady={fontsReady}
    />
  );
}

createRoot(document.getElementById('share-root')).render(<SharePage />);
