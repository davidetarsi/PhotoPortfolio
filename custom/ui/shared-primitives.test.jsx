import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { FallbackImage } from './FallbackImage.jsx';

const roots = [];
async function render(node) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push([root, container]);
  await act(async () => root.render(node));
  return { container, rerender: next => act(async () => root.render(next)) };
}
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  for (const [root, container] of roots.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('FallbackImage with reveal', () => {
  const proto = HTMLImageElement.prototype;
  afterEach(() => {
    delete proto.decode;
    delete proto.complete;
    delete proto.naturalWidth;
  });
  const load = async img => {
    await act(async () => {
      img.dispatchEvent(new Event('load'));
      await Promise.resolve();
    });
  };

  it('keeps the photo hidden until it is loaded and decoded, then shows it', async () => {
    proto.decode = vi.fn(() => Promise.resolve());
    const { container } = await render(<FallbackImage src="/a.webp" alt="A" reveal />);
    const img = container.querySelector('img');
    expect(img.dataset.reveal).toBe('pending');
    await load(img);
    expect(proto.decode).toHaveBeenCalled();
    expect(img.dataset.reveal).toBe('shown');
    expect(img.hasAttribute('data-reveal-instant')).toBe(false);
  });

  it('shows the photo after its load when decoding fails', async () => {
    proto.decode = vi.fn(() => Promise.reject(new Error('EncodingError')));
    const { container } = await render(<FallbackImage src="/a.webp" alt="A" reveal />);
    await load(container.querySelector('img'));
    expect(container.querySelector('img').dataset.reveal).toBe('shown');
  });

  it('shows a photo already in the cache at once, without fading', async () => {
    Object.defineProperty(proto, 'complete', { configurable: true, get: () => true });
    Object.defineProperty(proto, 'naturalWidth', { configurable: true, get: () => 10 });
    const { container } = await render(<FallbackImage src="/a.webp" alt="A" reveal />);
    const img = container.querySelector('img');
    expect(img.dataset.reveal).toBe('shown');
    expect(img.hasAttribute('data-reveal-instant')).toBe(true);
  });

  it('hides the photo again for a new source, and still calls the caller onLoad', async () => {
    const onLoad = vi.fn();
    const { container, rerender } = await render(
      <FallbackImage src="/a.webp" alt="A" reveal onLoad={onLoad} />,
    );
    await load(container.querySelector('img'));
    expect(onLoad).toHaveBeenCalledTimes(1);
    await rerender(<FallbackImage src="/b.webp" alt="B" reveal onLoad={onLoad} />);
    expect(container.querySelector('img').dataset.reveal).toBe('pending');
  });

  it('shows the fallback when the photo fails', async () => {
    const { container } = await render(
      <FallbackImage src="/a.webp" alt="A" reveal fallback={<span>none</span>} />,
    );
    await act(async () => container.querySelector('img').dispatchEvent(new Event('error')));
    expect(container.textContent).toBe('none');
  });

  it('leaves images without reveal as they are', async () => {
    const { container } = await render(<FallbackImage src="/a.webp" alt="A" />);
    expect(container.querySelector('img').hasAttribute('data-reveal')).toBe(false);
  });
});

describe('FallbackImage', () => {
  it('shows the image, then the fallback after an error, and tries again with a new source', async () => {
    const { container, rerender } = await render(
      <FallbackImage src="/a.webp" alt="A" loading="lazy" fallback={<span>none</span>} />,
    );
    const img = container.querySelector('img');
    expect(img.getAttribute('src')).toBe('/a.webp');
    expect(img.getAttribute('loading')).toBe('lazy');
    await act(async () => img.dispatchEvent(new Event('error')));
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('none');
    await rerender(<FallbackImage src="/b.webp" alt="B" fallback={<span>none</span>} />);
    expect(container.querySelector('img').getAttribute('src')).toBe('/b.webp');
  });

  it('shows the fallback without a source', async () => {
    const { container } = await render(<FallbackImage src="" alt="" fallback={<span>none</span>} />);
    expect(container.innerHTML).toBe('<span>none</span>');
  });
});
