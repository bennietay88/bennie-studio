import React, { useLayoutEffect, useRef } from "react";
import { Helmet as NativeHelmet } from "react-helmet-async";
import { mergeRobots, seoKey, type HeadRecord } from "./headMetadataPolicy";
export { HelmetProvider } from "react-helmet-async";

type HelmetProps = React.ComponentProps<typeof NativeHelmet>;
type Entry = { title: string; fallback: boolean; path: string; records: HeadRecord[] };
const entries = new Map<symbol, Entry>();
let initial: { path: string; matches: boolean; title: string; records: Map<string, HeadRecord> } | undefined;

function pathKey(path: string) { return path.replace(/\/+$/, "") || "/"; }
function readStaticHead() {
  if (initial) return initial;
  const records = new Map<string, HeadRecord>();
  for (const node of document.head.querySelectorAll("meta, link")) {
    const tag = node.tagName.toLowerCase() as HeadRecord["tag"];
    const attrs = Object.fromEntries(Array.from(node.attributes, attr => [attr.name, attr.value]));
    const key = seoKey(tag, attrs);
    if (key && !records.has(key)) records.set(key, { tag, attrs });
  }
  const path = pathKey(window.location.pathname);
  const canonical = records.get("canonical")?.attrs.href;
  let matches = true;
  if (canonical) {
    try {
      const url = new URL(canonical, window.location.href);
      matches = url.origin === window.location.origin && pathKey(url.pathname) === path;
      // Vercel aliases intentionally carry the production canonical URL.
      if ((window.location.hostname.endsWith(".vercel.app") || ["localhost", "127.0.0.1"].includes(window.location.hostname)) && url.hostname === "app.bennietay.com") {
        matches = pathKey(url.pathname) === path;
      }
    } catch { matches = false; }
  }
  initial = { path, matches, title: document.title, records };
  return initial;
}

function applyHead(records: Map<string, HeadRecord>) {
  const seen = new Set<string>();
  for (const node of document.head.querySelectorAll("meta, link")) {
    const key = seoKey(node.tagName.toLowerCase(), {
      name: node.getAttribute("name"), property: node.getAttribute("property"), rel: node.getAttribute("rel"),
    });
    if (!key) continue;
    const desired = records.get(key);
    if (!desired || seen.has(key)) { node.remove(); continue; }
    for (const attr of Array.from(node.attributes)) {
      if (!(attr.name in desired.attrs)) node.removeAttribute(attr.name);
    }
    for (const [name, value] of Object.entries(desired.attrs)) {
      if (node.getAttribute(name) !== value) node.setAttribute(name, value);
    }
    seen.add(key);
  }
  for (const [key, record] of records) {
    if (seen.has(key)) continue;
    const node = document.createElement(record.tag);
    for (const [name, value] of Object.entries(record.attrs)) node.setAttribute(name, value);
    document.head.appendChild(node);
  }
}

function syncHead() {
  if (typeof document === "undefined") return;
  const snapshot = readStaticHead();
  const path = pathKey(window.location.pathname);
  const sameDocument = snapshot.matches && path === snapshot.path;
  const active = [...entries.values()].filter(entry => entry.fallback || entry.path === path);
  const explicit = active.filter(entry => !entry.fallback);
  const fallback = active.filter(entry => entry.fallback);
  const routeTitle = explicit.filter(entry => entry.title).at(-1)?.title;
  const value = routeTitle || (sameDocument ? snapshot.title : "") ||
    fallback.filter(entry => entry.title).at(-1)?.title || "Bennie Studio";
  if (document.title !== value || !document.head.querySelector("title")) document.title = value;

  const desired = new Map<string, HeadRecord>();
  const directives = new Map<string, string[]>();
  let strictReferrer: HeadRecord | undefined;
  const add = (record: HeadRecord) => {
    const key = seoKey(record.tag, record.attrs);
    if (!key) return;
    if (["robots", "googlebot", "bingbot"].includes(key)) {
      const values = directives.get(key) || [];
      values.push(record.attrs.content || "");
      directives.set(key, values);
    }
    if (key === "referrer" && record.attrs.content?.toLowerCase() === "no-referrer") strictReferrer = record;
    desired.set(key, record);
  };

  // Defaults < matching static page < route metadata. Never reuse another
  // page's description, canonical URL, image or robots policy after navigation.
  fallback.forEach(entry => entry.records.forEach(add));
  const baselineReferrer = snapshot.records.get("referrer");
  if (baselineReferrer) add(baselineReferrer);
  if (sameDocument) snapshot.records.forEach(add);
  explicit.forEach(entry => entry.records.forEach(add));

  // A restrictive directive from any active owner must not be overwritten
  // by a global index/follow default or a CMS update.
  for (const [key, values] of directives) {
    const record = desired.get(key)!;
    desired.set(key, { ...record, attrs: { ...record.attrs, content: mergeRobots(values) } });
  }
  if (strictReferrer) desired.set("referrer", strictReferrer);

  // When the page supplies its own primary metadata but no social equivalent,
  // use its primary metadata rather than a generic global social title.
  const routeKeys = new Set(explicit.flatMap(entry => entry.records.map(record => seoKey(record.tag, record.attrs))));
  const derive = (key: string, content?: string) => {
    if (content && !routeKeys.has(key) && desired.has(key)) {
      desired.set(key, { tag: "meta", attrs: { property: key, content } });
    }
  };
  derive("og:title", routeTitle);
  if (routeKeys.has("description")) derive("og:description", desired.get("description")?.attrs.content);
  if (routeKeys.has("canonical")) derive("og:url", desired.get("canonical")?.attrs.href);
  applyHead(desired);
}

function titleText(value: React.ReactNode): string {
  return React.Children.toArray(value).map(child =>
    typeof child === "string" || typeof child === "number" ? String(child) : ""
  ).join("").trim();
}

function asRecord(tag: HeadRecord["tag"], props: Record<string, unknown>): HeadRecord | undefined {
  if (!seoKey(tag, props)) return;
  const value = props[tag === "meta" ? "content" : "href"];
  if (typeof value !== "string" || !value.trim()) return;
  const attrs: Record<string, string> = {};
  for (const [key, val] of Object.entries(props)) {
    if (typeof val === "string" && ["name", "property", "content", "rel", "href", "media"].includes(key)) attrs[key] = val;
  }
  return { tag, attrs };
}

/** Single client owner for title and known singleton SEO metadata. */
export function Helmet({ children, title, defaultTitle, titleTemplate, meta, link, ...rest }: HelmetProps) {
  const token = useRef(Symbol("document-head")).current;
  const records: HeadRecord[] = [];
  let fromChild = "";
  // Strip managed nodes before React 19 can hoist them. Walk fragments used
  // by tenant sites, while retaining all other Helmet children and attributes.
  function filter(nodes: React.ReactNode): React.ReactNode[] {
    return React.Children.toArray(nodes).flatMap(child => {
      if (!React.isValidElement<Record<string, unknown>>(child)) return [child];
      if (child.type === React.Fragment) {
        return [React.cloneElement(child, undefined, ...filter(child.props.children as React.ReactNode))];
      }
      if (child.type === "title") {
        fromChild = titleText(child.props.children as React.ReactNode) || fromChild;
        return [];
      }
      if ((child.type === "meta" || child.type === "link") && seoKey(child.type, child.props)) {
        const record = asRecord(child.type, child.props);
        if (record) records.push(record);
        return [];
      }
      return [child];
    });
  }
  const unmanagedChildren = filter(children);
  const unmanagedMeta = meta?.filter(props => {
    // React's typed DOM props are interfaces without a string index signature.
    // Copy into a plain attribute record rather than casting away type safety.
    const attrs: Record<string, unknown> = { ...props };
    if (!seoKey("meta", attrs)) return true;
    const record = asRecord("meta", attrs);
    if (record) records.push(record);
    return false;
  });
  const unmanagedLink = link?.filter(props => {
    const attrs: Record<string, unknown> = { ...props };
    if (!seoKey("link", attrs)) return true;
    const record = asRecord("link", attrs);
    if (record) records.push(record);
    return false;
  });
  const explicit = fromChild || (typeof title === "string" ? title.trim() : "");
  const fallback = typeof defaultTitle === "string" ? defaultTitle.trim() : "";
  const value = explicit && titleTemplate ? titleTemplate.replace(/%s/g, () => explicit) : explicit || fallback;
  const path = typeof window === "undefined" ? "/" : pathKey(window.location.pathname);
  const signature = JSON.stringify({ title: value, fallback: !explicit && !!fallback, path, records });

  useLayoutEffect(() => {
    entries.set(token, JSON.parse(signature) as Entry);
    syncHead();
  }, [token, signature]);
  useLayoutEffect(() => () => {
    entries.delete(token);
    syncHead();
  }, [token]);

  return <NativeHelmet {...rest} meta={unmanagedMeta} link={unmanagedLink}>{unmanagedChildren}</NativeHelmet>;
}
