import React from "react";
import {
  emptyUnit,
  fields,
  tour,
  media,
  type PropertyData,
  type Unit,
} from "./model";

export function PropertyEditor({
  value,
  save,
}: {
  value?: PropertyData;
  save: (v: PropertyData) => void;
}) {
  const data = value || { layout: "residence", units: [], video: "" };
  const input = "block w-full border rounded p-2 bg-white text-slate-900";
  return (
    <fieldset className="space-y-3 text-sm">
      <label>
        Property template
        <select
          className={input}
          value={value?.layout || ""}
          onChange={(e) =>
            save({ ...data, layout: e.target.value as PropertyData["layout"] })
          }
        >
          <option value="">Standard hero</option>
          <option value="residence">Residence · Blue</option>
          <option value="collection">Collection · Emerald</option>
        </select>
      </label>
      {value?.layout && (
        <>
          <label>
            Video tour URL
            <input
              className={input}
              placeholder="YouTube, HTTPS MP4 or WebM"
              value={data.video}
              onChange={(e) => save({ ...data, video: e.target.value })}
            />
          </label>
          {data.video && !tour(data.video) && (
            <p>Unsupported video URL. Tour hidden.</p>
          )}
          {data.units.map((unit, i) => (
            <fieldset key={i} className="space-y-2 border rounded p-3">
              <legend>Layout {i + 1}</legend>
              {(Object.keys(fields) as (keyof Unit)[]).map((k) => (
                <label key={k} className="block">
                  {fields[k]}
                  <input
                    className={input}
                    value={unit[k]}
                    onChange={(e) =>
                      save({
                        ...data,
                        units: data.units.map((u, j) =>
                          j === i ? { ...u, [k]: e.target.value } : u,
                        ),
                      })
                    }
                  />
                </label>
              ))}
              {!unit.name.trim() && <p>Enter a name to display this layout.</p>}
              {unit.plan && !media(unit.plan) && (
                <p>Use an HTTPS floor plan URL.</p>
              )}
              <button
                type="button"
                onClick={() =>
                  save({ ...data, units: data.units.filter((_, j) => i !== j) })
                }
              >
                Remove layout
              </button>
            </fieldset>
          ))}
          {data.units.length < 12 && (
            <button
              type="button"
              className="border p-2"
              onClick={() =>
                save({ ...data, units: [...data.units, emptyUnit()] })
              }
            >
              + Add property or unit
            </button>
          )}
        </>
      )}
    </fieldset>
  );
}
