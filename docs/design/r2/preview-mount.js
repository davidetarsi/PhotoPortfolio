import { createRoot } from 'react-dom/client';

export function mountPreview({ navContainer, rootContainer, navigation, site, content }) {
  const navHandle = navigation.mount(navContainer, { site });
  const root = createRoot(rootContainer);
  root.render(content);

  let destroyed = false;
  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      root.unmount();
      navHandle.destroy();
    },
  };
}
