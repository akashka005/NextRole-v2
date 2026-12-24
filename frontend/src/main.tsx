import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { startAnimatedFavicon } from './lib/favicon';

startAnimatedFavicon();

createRoot(document.getElementById('root')!).render(<App />);
