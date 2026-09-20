import { RouterProvider } from 'react-router';
import { MotionConfig } from 'motion/react';
import { router } from './routes';

export default function App() {
  return (
    // reducedMotion="user" - every Framer animation in the app honours the
    // OS "reduce motion" setting without each component checking.
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen">
        <RouterProvider router={router} />
      </div>
    </MotionConfig>
  );
}