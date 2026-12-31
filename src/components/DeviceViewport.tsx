import { createPortal } from "react-dom";
import React from "react";

// The isolated document gives each device preview its own CSS viewport. The
// viewport meta tag is essential: without it, mobile emulation can retain the
// browser's 980px fallback layout width and keep desktop breakpoints active.
export function DeviceViewport({ children }: React.PropsWithChildren) {
  const [mount, setMount] = React.useState<HTMLElement | null>(null);
  const attach = React.useCallback((frame: HTMLIFrameElement | null) => {
    const doc = frame?.contentDocument;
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

    document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
      doc.head.appendChild(node.cloneNode(true));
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
