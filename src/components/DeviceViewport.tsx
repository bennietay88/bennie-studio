import { createPortal } from "react-dom";
import React from "react";
// Give the renderer its own CSS viewport without loading a second preview URL
// or running the prospect view reporter again.
export function DeviceViewport({ children }: React.PropsWithChildren) {
  const [mount, setMount] = React.useState<HTMLElement | null>(null);
  const attach = React.useCallback((frame: HTMLIFrameElement | null) => {
    const doc = frame?.contentDocument;
    if (!doc || !doc.body || doc.body.dataset.previewMounted) return;
    doc.body.dataset.previewMounted = "true";
    doc.documentElement.lang = document.documentElement.lang || "en";
    document.head.querySelectorAll('link[rel="stylesheet"], style').forEach(node => {
      doc.head.appendChild(node.cloneNode(true));
    });
    setMount(doc.body);
  }, []);
  return (
    <>
      <iframe ref={attach} onLoad={event => attach(event.currentTarget)}
        title="Responsive website preview"
        className="block h-[80dvh] min-h-[420px] w-full border-0 bg-white" />
      {mount && createPortal(children, mount)}
    </>
  );
}
