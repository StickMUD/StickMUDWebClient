import { createRoot } from 'react-dom/client';
import { MudletWebApp } from '@mudlet/mudlet-web';
import '@mudlet/mudlet-web/styles.css';
import { brand } from './brand';

createRoot(document.getElementById('root')!).render(<MudletWebApp brand={brand} />);
