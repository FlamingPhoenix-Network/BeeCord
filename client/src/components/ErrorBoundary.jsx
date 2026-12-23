import { useState } from "react";

export class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null, errorInfo: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error("ErrorBoundary caught:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 text-red-400 bg-red-900/20 rounded-lg border border-red-500/30">
          <h2 className="text-lg font-bold mb-2">BeeHex encountered an error</h2>
          <pre className="text-sm text-red-300 mb-2 whitespace-pre-wrap">
            {this.state.error?.message || String(this.state.error)}
          </pre>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="btn-ghost px-3 py-1 rounded text-sm"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
