export function imageLoadFailures(images) {
  return images
    .filter(({ src, complete, naturalWidth }) => src && (!complete || naturalWidth <= 0))
    .map(({ src }) => src);
}
