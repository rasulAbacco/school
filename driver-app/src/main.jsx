import { Component } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { t } from "./lib/strings";
import { Button, Note } from "./components/ui";

// Never a blank screen: the trip is stored on the phone, so opening again
// brings it back with the End trip button
class Guard extends Component {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="safe-top grid min-h-dvh content-center gap-4 bg-ink px-5 pb-10">
        <Note tone="bad">{t("crashed")}</Note>
        <Button tone="bus" onClick={() => window.location.reload()}>{t("openAgain")}</Button>
      </div>
    );
  }
}

createRoot(document.getElementById("root")).render(<Guard><App /></Guard>);
