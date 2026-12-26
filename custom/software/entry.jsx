import '/src/api/base.css';
import { startReactPage } from '../page-shell.js';
import { SoftwarePage } from './SoftwarePage.jsx';

const { render } = startReactPage('software', document.getElementById('software-root'));
render(<SoftwarePage />);
