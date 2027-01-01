import { createRoot } from 'react-dom/client';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/geist';
import '../../../src/styles/tokens.css';
import './ui.css';
import App from './App';

createRoot(document.getElementById('root')).render(<App />);
