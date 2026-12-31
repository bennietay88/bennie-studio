import { createPortal } from "react-dom";
import React from "react";
import "./DesignPackHero.css";

// The isolated document gives each device preview its own CSS viewport. The
// viewport meta tag is essential: without it, mobile emulation can retain the
// browser's 980px fallback layout width and keep desktop breakpoints active.
export function DeviceViewport({ children }: React.PropsWithChildren) {
  const [mount, setMount] = React.useState<HTMLElement | null>(null);
  const styleObserver = React.useRef<MutationObserver | null>(null);
  const styleClones = React.useRef(new Map<Node, Node>());

  const attach = React.useCallback((frame: HTMLIFrameElement | null) => {
    if (!frame) {
      styleObserver.current?.disconnect();
      styleObserver.current = null;
      styleClones.current.clear();
      return;
    }
    const doc = frame.contentDocument;
    if (!doc || !doc.body || doc.body.dataset.previewMounted) return;

    doc.body.dataset.previewMounted = "true";
    doc.documentElement.lang = document.documentElement.lang || "en";
    doc.documentElement.style.width = "100%";
    doc.documentElement.style.minWidth = "0";
    doc.body.style.width = "100%";
    doc.body.style.minWidth = "0";
    doc.body.style.margin = "0";
    doc.body.style.padding = "0";
    doc.body.style.overflowX = "hidden";

    let viewport = doc.head.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!viewport) {
      viewport = doc.createElement("meta");
      viewport.name = "viewport";
      doc.head.appendChild(viewport);
    }
    viewport.content = "width=device-width, initial-scale=1, viewport-fit=cover";

    // The website renderer is lazy-loaded inside this iframe. Copying the
    // document head only once misses its CSS (and any later theme styles).
    // Mirror stylesheet links and style tags as they arrive so the isolated
    // preview always renders with the same design system as the host page.
    const syncStyles = () => {
      document.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style').forEach((source) => {
        let clone = styleClones.current.get(source) as HTMLLinkElement | HTMLStyleElement | undefined;
        if (!clone) {
          clone = source.cloneNode(true) as HTMLLinkElement | HTMLStyleElement;
          if (source instanceof HTMLLinkElement && clone instanceof HTMLLinkElement) {
            // Resolve relative Vite asset paths against the host document before
            // placing the link in the about:blank preview iframe. Its base URL
            // can differ, otherwise CSS chunks may 404 and leave pack layouts
            // with browser-default block flow.
            clone.href = source.href;
          }
          styleClones.current.set(source, clone);
          doc.head.appendChild(clone);
          return;
        }

        if (source instanceof HTMLStyleElement && clone instanceof HTMLStyleElement) {
          if (clone.textContent !== source.textContent) clone.textContent = source.textContent;
        } else if (source instanceof HTMLLinkElement && clone instanceof HTMLLinkElement) {
          if (clone.href !== source.href) clone.href = source.href;
          ["media", "disabled", "crossorigin", "integrity", "referrerpolicy"].forEach((attribute) => {
            const value = source.getAttribute(attribute);
            if (value === null) clone?.removeAttribute(attribute);
            else if (clone?.getAttribute(attribute) !== value) clone?.setAttribute(attribute, value);
          });
        }
      });
    };

    syncStyles();
    styleObserver.current?.disconnect();
    styleObserver.current = new MutationObserver(syncStyles);
    styleObserver.current.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["rel", "href", "media", "disabled", "crossorigin", "integrity", "referrerpolicy"],
    });

    const reset = doc.createElement("style");
    reset.dataset.previewViewportReset = "true";
    reset.textContent = "html,body{width:100%;min-width:0;margin:0;padding:0;overflow-x:hidden}*{box-sizing:border-box}";
    doc.head.appendChild(reset);

    setMount(doc.body);
  }, []);

  return (
    <>
      <iframe
        ref={attach}
        onLoad={(event) => attach(event.currentTarget)}
        title="Responsive website preview"
        className="block h-[80dvh] min-h-[420px] w-full border-0 bg-white"
      />
      {mount ? createPortal(children, mount) : null}
    </>
  );
}
