import '/src/api/base.css';
import { flushSync } from 'react-dom';
import { isPreview } from '/src/api/index.js';
import { startReactPage } from '../page-shell.js';
import { parseProjectSlug } from './addresses.js';
import { softwareArrival } from './data/arrival.js';
import { SoftwarePage } from './SoftwarePage.jsx';

const initialSlug = parseProjectSlug(window.location.pathname);
const { render } = startReactPage('software', document.getElementById('software-root'));
// Drawn before the script ends: the browser shows the page only then (renderBlocking in
// pages.config.js), so after the passage the board is there from the first frame.
flushSync(() =>
  render(
    <SoftwarePage
      initialSlug={initialSlug}
      initial={initialSlug || isPreview() ? null : softwareArrival.take()}
    />,
  ),
);
