import { useState, useEffect, useCallback, useRef } from "react";

export { useState, useEffect, useCallback, useRef } from "react";

// Minimal hash-based router to avoid react-router-dom Vite build issues
const createRouter = () => {
  const listeners = new Set();
  const getPath = () => window.location.hash.replace(/^#\/?/, "") || "/";
  const setPath = (path) => {
    window.history.pushState(null, "", `#${path}`);
    listeners.forEach((fn) => fn());
  };
  const replacePath = (path) => {
    window.history.replaceState(null, "", `#${path}`);
    listeners.forEach((fn) => fn());
  };

  const handlePopState = () => listeners.forEach((fn) => fn());

  return {
    getPath,
    setPath,
    replacePath,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    handlePopState,
  };
};

const router = createRouter();

export function useLocation() {
  const [path, setPath] = useState(router.getPath());
  useEffect(() => {
    const unsub = router.subscribe(() => setPath(router.getPath()));
    window.addEventListener("popstate", router.handlePopState);
    return () => {
      unsub();
      window.removeEventListener("popstate", router.handlePopState);
    };
  }, []);
  return { pathname: path };
}

export function useNavigate() {
  const navigate = useCallback(
    (to, options = {}) => {
      if (options.replace) {
        router.replacePath(to);
      } else {
        router.setPath(to);
      }
    },
    []
  );
  return navigate;
}

export function useParams() {
  const [path, setPath] = useState(router.getPath());
  useEffect(() => {
    const unsub = router.subscribe(() => setPath(router.getPath()));
    window.addEventListener("popstate", router.handlePopState);
    return () => {
      unsub();
      window.removeEventListener("popstate", router.handlePopState);
    };
  }, []);
  // Extract path params from patterns like /servers/:serverId
  const matchParams = (pattern) => {
    const regex = new RegExp(
      "^" + pattern.replace(/:(\w+)/g, "([^/]+)") + "$"
    );
    const match = path.match(regex);
    if (!match) return {};
    const keys = pattern.match(/:(\w+)/g) || [];
    return keys.reduce((params, key, i) => {
      params[key.slice(1)] = match[i + 1];
      return params;
    }, {});
  };
  return matchParams;
}

export function Router({ children }) {
  return children;
}

export default Router;
