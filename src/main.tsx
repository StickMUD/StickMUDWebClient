import { lazy, Suspense, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { setClientState } from './bridge';
import { warmInterface } from './interface';
import { Landing } from './Landing';

// The sign-in page is small and shows at once. Mudlet Web is large and loads
// behind it.
const loading: Promise<{ default: ComponentType }> = import('./app').then(
    app => {
        warmInterface();
        return app;
    },
    () => {
        setClientState('failed');
        return { default: () => <></> };
    },
);
const App = lazy(() => loading);

createRoot(document.getElementById('root')!).render(
    <>
        <Landing />
        <Suspense fallback={null}><App /></Suspense>
    </>,
);
