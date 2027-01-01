import { Component, type ErrorInfo, type ReactNode } from "react";
import { sendAlert } from "../../lib/alerts";

/** Shows a way back instead of a blank page if something breaks while drawing the site. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    sendAlert(error);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-md px-6 py-32 text-center">
        <h1 className="text-3xl">Something broke</h1>
        <p className="mt-3 text-muted">Reloading usually fixes it. Your cart is safe.</p>
        <button onClick={() => window.location.assign("/")} className="mt-6 h-11 rounded-md bg-accent px-5 text-sm font-medium text-white">Reload the shop</button>
      </main>
    );
  }
}

export default ErrorBoundary;
