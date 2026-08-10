import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import { ThemeProvider } from "./theme/theme-provider.tsx";
import "./styles/index.css";

import React from "react";
class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null };
  static getDerivedStateFromError(error: any) { return { hasError: true, error }; }
  render() {
    if (this.state.hasError) return <div style={{background:'red',color:'white',padding:'20px'}}><h1>Runtime Error!</h1><pre>{String(this.state.error?.stack || this.state.error)}</pre></div>;
    return (this.props as any).children;
  }
}

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <ThemeProvider defaultTheme="system" storageKey="globalerp-ui-theme">
      <App />
    </ThemeProvider>
  </ErrorBoundary>
);
