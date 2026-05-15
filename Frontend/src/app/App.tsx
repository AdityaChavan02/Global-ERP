import { RouterProvider } from 'react-router';
import { router } from './routes';

export default function App() {
  return (
    <div className="relative min-h-screen theme-transition">
      <RouterProvider router={router} />
    </div>
  );
}