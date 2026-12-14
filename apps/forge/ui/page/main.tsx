import { createRoot } from 'react-dom/client';
import '../shared/styles.css';
import { enableTheme } from '../shared/theme';
import { App } from './App';

enableTheme();
createRoot(document.getElementById('root') as HTMLElement).render(<App />);
