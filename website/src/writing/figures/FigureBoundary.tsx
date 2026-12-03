import { Component, type ComponentType, type ErrorInfo, type ReactNode } from "react";

interface BoundaryProps {
  /** The MDX name of what's inside, for the console. */
  name: string;
  children: ReactNode;
}

/**
 * One MDX component's failure stays its own: in its place a note that it couldn't be shown and a
 * way to try it again, and the rest of the post reads on.
 */
export class FigureBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`<${this.props.name}> failed to render`, error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="fig-failed" role="note">
        <p>This part of the post couldn't be shown.</p>
        <button type="button" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </div>
    );
  }
}

/** `component` inside its own `FigureBoundary`, under the same props. */
export function guarded<P extends object>(name: string, component: ComponentType<P>) {
  const Inner = component;
  function Guarded(props: P) {
    return (
      <FigureBoundary name={name}>
        <Inner {...props} />
      </FigureBoundary>
    );
  }
  Guarded.displayName = `Guarded(${name})`;
  return Guarded;
}
