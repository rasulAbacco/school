// A page that is loaded when it is opened.
//   const Marks = lazyPage(() => import("./pages/Marks"));
import { Component, Suspense, lazy } from "react";

const RELOADED = "lazyPage.reloaded";

/**
 * After a new version is put on the server, a page that was open still asks for
 * the old files. Load the site again once; if that does not help, show a button.
 */
const withReload = (load) => () =>
  load().then(
    (page) => {
      sessionStorage.removeItem(RELOADED);
      return page;
    },
    (error) => {
      if (!navigator.onLine || sessionStorage.getItem(RELOADED)) throw error;
      sessionStorage.setItem(RELOADED, "1");
      window.location.reload();
      return new Promise(() => {});
    },
  );

export function PageLoading() {
  return (
    <div role="status" aria-label="Loading" style={{ display: "grid", placeItems: "center", minHeight: "50vh" }}>
      <style>{"@keyframes page-spin{to{transform:rotate(360deg)}}"}</style>
      <span style={{ width: 34, height: 34, borderRadius: "50%", border: "3px solid #C8DCF0", borderTopColor: "#384959", animation: "page-spin .8s linear infinite" }} />
    </div>
  );
}

class Retry extends Component {
  state = { failed: false };
  static getDerivedStateFromError = (error) => {
    // Only a file that could not be loaded; every other error goes on as before
    if (!/dynamically imported module|Importing a module|preload CSS/i.test(error?.message || "")) throw error;
    return { failed: true };
  };
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ display: "grid", placeItems: "center", alignContent: "center", gap: 14, minHeight: "50vh", padding: 20, textAlign: "center", color: "#243340" }}>
        This page could not be loaded. Check your internet connection.
        <button type="button" onClick={() => window.location.reload()} style={{ padding: "10px 22px", borderRadius: 10, border: 0, background: "#384959", color: "#fff", fontWeight: 700 }}>
          Try again
        </button>
      </div>
    );
  }
}

export function lazyPage(load) {
  const Page = lazy(withReload(load));
  return function LazyPage(props) {
    return (
      <Retry>
        <Suspense fallback={<PageLoading />}>
          <Page {...props} />
        </Suspense>
      </Retry>
    );
  };
}
