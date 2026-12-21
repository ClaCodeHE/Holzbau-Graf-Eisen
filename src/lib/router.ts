/**
 * Einfache Navigation über die Adresse (#/...). So funktioniert der
 * Zurück-Knopf im Browser und das Zurück-Wischen am iPhone.
 */
import { useEffect, useState } from "react";

export type Route =
  | { name: "home" }
  | { name: "team" }
  | { name: "stunden" }
  | { name: "customer"; customer: string; showList?: boolean }
  | { name: "job"; customer: string; job: string }
  | { name: "category"; customer: string; job: string; category: string };

const enc = encodeURIComponent;

export function routeToHash(r: Route): string {
  switch (r.name) {
    case "home":
      return "#/";
    case "team":
      return "#/team";
    case "stunden":
      return "#/stunden";
    case "customer":
      return `#/k/${enc(r.customer)}${r.showList ? "/auftraege" : ""}`;
    case "job":
      return `#/k/${enc(r.customer)}/a/${enc(r.job)}`;
    case "category":
      return `#/k/${enc(r.customer)}/a/${enc(r.job)}/${enc(r.category)}`;
  }
}

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(safeDecode);
  if (parts[0] === "team") return { name: "team" };
  if (parts[0] === "stunden") return { name: "stunden" };
  if (parts[0] === "k" && parts[1]) {
    const customer = parts[1];
    if (parts[2] === "a" && parts[3]) {
      if (parts[4]) return { name: "category", customer, job: parts[3], category: parts[4] };
      return { name: "job", customer, job: parts[3] };
    }
    return { name: "customer", customer, showList: parts[2] === "auftraege" };
  }
  return { name: "home" };
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function navigate(r: Route, replace = false) {
  const hash = routeToHash(r);
  if (replace) history.replaceState(null, "", hash);
  else location.hash = hash;
  if (replace) window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
