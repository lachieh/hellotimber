import { Component, type ReactNode } from "react";

export class StageBoundary extends Component<{
  children: ReactNode;
  fallback?: ReactNode;
  onError?: () => void;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
