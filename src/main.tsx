import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource/space-mono/400.css';
import '@fontsource/space-mono/700.css';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';

// a cena usa as fontes no canvas, então espera elas carregarem
Promise.all([
  document.fonts.load('800 16px "Baloo 2"'),
  document.fonts.load('700 16px "Baloo 2"'),
  document.fonts.load('800 15px "Nunito"'),
]).finally(() => {
  createRoot(document.getElementById('root')!).render(<App />);
});
