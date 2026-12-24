import { Component, type ReactNode } from "react";
import { Button } from "../primitives/button";
import { Message } from "./DataState";

/** Takes the place of a page that crashed, which would otherwise leave an empty window. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  static getDerivedStateFromError = () => ({ hasFailed: true });

  override state = { hasFailed: false };

  override render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <div role="alert">
        <Message
          title="Something went wrong"
          action={
            <Button variant="outline" onClick={() => window.location.reload()}>
              Reload
            </Button>
          }
        />
      </div>
    );
  }
}
