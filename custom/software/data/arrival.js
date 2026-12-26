import { createArrival } from '../../navigation/passage/arrival.js';
import { software } from './collection.js';

/** What the photography page leaves for this one: what loadSoftware gives (public.js). */
export const softwareArrival = createArrival(
  'software-arrival',
  data =>
    typeof data?.site?.name === 'string' &&
    data.projects?.ok === true &&
    software.validate(data.projects.doc).ok,
);
