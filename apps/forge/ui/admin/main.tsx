import { createRoot } from 'react-dom/client';
import '../shared/styles.css';
import { enableTheme } from '../shared/theme';
import { Admin } from './Admin';

enableTheme();
createRoot(document.getElementById('root') as HTMLElement).render(<Admin />);
