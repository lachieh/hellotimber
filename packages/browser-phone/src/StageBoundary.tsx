import { Component, type ReactNode } from "react";

export class StageBoundary extends Component<{
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: unknown) => void;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
