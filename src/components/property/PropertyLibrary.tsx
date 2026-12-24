import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { PropertySite } from "./PropertySite";
import { emptyUnit, type PropertyData } from "./model";

export function PropertyLibrary() {
  const [layout, choose] = useState<PropertyData["layout"]>("residence");
  const [video, setVideo] = useState(""),
    [selected, select] = useState("");
  const units = ["Garden", "Terrace", "Sky"].map((name, i) => ({
    ...emptyUnit(),
    name,
    beds: String(i + 1),
    baths: "1",
    area: 650 + 350 * i + " sq ft",
    price: "RM " + (480 + 200 * i) + ",000",
    location: ["Park", "Lake", "Hill"][i],
  }));
  return (
    <Dialog>
      <DialogTrigger className="rounded-lg border px-3 py-2 text-sm">Property templates</DialogTrigger>
      <DialogContent className="!max-w-[96vw] max-h-[92vh] overflow-auto">
        <DialogTitle>Property templates · Demo only</DialogTitle>
        <div className="flex flex-wrap gap-3">
          <select
            aria-label="Template"
            value={layout}
            onChange={(e) => choose(e.target.value as PropertyData["layout"])}
          >
            <option value="residence">Residence</option>
            <option value="collection">Collection</option>
          </select>
          <input
            className="border p-2 grow"
            aria-label="Try video URL"
            placeholder="Try a YouTube or HTTPS MP4 / WebM URL"
            value={video}
            onChange={(e) => setVideo(e.target.value)}
          />
        </div>
        <p>
          Choose a property template in the website editor’s hero settings to
          add your own plans and prices.
        </p>
        <PropertySite
          key={layout + video}
          data={{ layout, units, video }}
          title={
            layout === "residence"
              ? "Park Residences"
              : "The Lakeside Collection"
          }
          action="Request details"
          demo
          enquire={(u) => select(u || "")}
        />
        {selected && (
          <p role="status" className="sticky bottom-0 bg-white p-3">
            Demo enquiry for {selected}. Nothing was sent.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
