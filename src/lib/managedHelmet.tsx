import React, { useLayoutEffect, useRef } from "react";
import { Helmet as NativeHelmet } from "react-helmet-async";
export { HelmetProvider } from "react-helmet-async";

type HelmetProps = React.ComponentProps<typeof NativeHelmet>;
type Entry = { title: string; fallback: boolean };
const titles = new Map<symbol, Entry>();
let initialTitle: string | undefined;
let initialPath: string | undefined;

function syncTitle() {
  if (typeof document === "undefined") return;
  initialTitle ??= document.title;
  initialPath ??= window.location.pathname;
  const entries = [...titles.values()];
  const explicit = entries.filter(entry => !entry.fallback).at(-1);
  const fallback = entries.filter(entry => entry.fallback).at(-1);
  const value = explicit?.title ||
    (window.location.pathname === initialPath ? initialTitle : "") ||
    fallback?.title || initialTitle || "Bennie Studio";
  // Assigning document.title updates the existing static HTML title instead
  // of hoisting a second title through React 19. No React-managed nodes removed.
  if (document.title !== value || !document.head.querySelector("title")) document.title = value;
}

function titleText(value: React.ReactNode): string {
  return React.Children.toArray(value).map(child =>
    typeof child === "string" || typeof child === "number" ? String(child) : ""
  ).join("").trim();
}

/**
 * Single title owner for the Vite client. Preserve the upstream library for
 * other metadata and retain the pre-JavaScript static title for crawlers.
 * Empty titles cannot override a non-empty route title. App-wide defaults
 * have lower priority than route titles, even when settings arrive later.
 */
export function Helmet({ children, title, defaultTitle, titleTemplate, ...rest }: HelmetProps) {
  const token = useRef(Symbol("document-title")).current;
  const metadata = React.Children.toArray(children);
  const titleElement = metadata.filter(child =>
    React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === "title"
  ).at(-1);
  const fromChild = React.isValidElement<{ children?: React.ReactNode }>(titleElement)
    ? titleText(titleElement.props.children) : "";
  const explicit = fromChild || (typeof title === "string" ? title.trim() : "");
  const fallback = typeof defaultTitle === "string" ? defaultTitle.trim() : "";
  const value = explicit && titleTemplate ? titleTemplate.replace(/%s/g, () => explicit) : explicit || fallback;

  useLayoutEffect(() => {
    if (!value) return;
    titles.set(token, { title: value, fallback: !explicit });
    syncTitle();
    return () => {
      titles.delete(token);
      syncTitle();
    };
  }, [token, value, explicit]);

  return <NativeHelmet {...rest}>{metadata.filter(child =>
    !(React.isValidElement(child) && child.type === "title")
  )}</NativeHelmet>;
}
