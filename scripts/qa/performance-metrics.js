export function performanceMetrics({ navigation, resources, layoutShiftScore }) {
  const imageResources = resources.filter(resource => resource.initiatorType === 'img');
  const duration = end =>
    Number.isFinite(end) && end > 0 ? Math.round((end - navigation.startTime) * 100) / 100 : null;

  return {
    domContentLoadedMs: duration(navigation.domContentLoadedEventEnd),
    loadEventMs: duration(navigation.loadEventEnd),
    transferredBytes: resources.reduce(
      (total, resource) => total + (resource.transferSize || 0),
      navigation.transferSize || 0,
    ),
    imageRequests: imageResources.length,
    imageTransferredBytes: imageResources.reduce(
      (total, resource) => total + (resource.transferSize || 0),
      0,
    ),
    layoutShiftScore: Number.isFinite(layoutShiftScore) ? layoutShiftScore : 0,
  };
}
