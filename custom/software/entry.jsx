import '/src/api/base.css';
import { startReactPage } from '../page-shell.js';
import { parseProjectSlug } from './addresses.js';
import { SoftwarePage } from './SoftwarePage.jsx';

const { render } = startReactPage('software', document.getElementById('software-root'));
render(<SoftwarePage initialSlug={parseProjectSlug(window.location.pathname)} />);
