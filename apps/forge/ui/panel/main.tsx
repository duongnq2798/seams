import { createRoot } from 'react-dom/client';
import '../shared/styles.css';
import { enableTheme } from '../shared/theme';
import { Panel } from './Panel';

enableTheme();
createRoot(document.getElementById('root') as HTMLElement).render(<Panel />);
