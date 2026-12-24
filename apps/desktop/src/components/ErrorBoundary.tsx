import { AlertCircle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  viewKey?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected rendering error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Alpha Atlas view error:", error, info);
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.viewKey !== this.props.viewKey) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-md rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6" style={{ color: "var(--danger)" }} />
          <h2 className="mt-3 text-[14px] font-semibold">View failed to render</h2>
          <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: "" })}
            className="btn-secondary mt-4 h-8 px-3"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
