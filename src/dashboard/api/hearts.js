import { useQuery } from '@tanstack/react-query';
import { ApiError, request } from './client.js';

/** Query key for the hearts visitors gave the published photos. */
export const hearts = ['hearts'];

/** @returns {import('@tanstack/react-query').UseQueryResult<Array<object>, Error>} */
export function useHearts() {
  return useQuery({
    queryKey: hearts,
    queryFn: async () => {
      const body = await request('/api/admin/hearts');
      if (!Array.isArray(body?.hearts)) {
        throw new ApiError(200, { error: 'INVALID_HEARTS_RESPONSE' });
      }
      return body.hearts;
    },
    retry: (failureCount, error) => !(error instanceof ApiError) && failureCount < 1,
  });
}
