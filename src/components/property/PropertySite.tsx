import React, { useState } from "react";
import { fields, media, tour, type PropertyData, type Unit } from "./model";
import "./property.css";

function Floor({ unit, demo }: { unit: Unit; demo: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [broken, failed] = useState(false);
  const src = media(unit.plan);
  const rooms = Number(unit.beds);
  return (
    <div className="estate-plan">
      <div className="estate-tools">
        <strong>{unit.name}</strong>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom === 1}
          onClick={() => setZoom(zoom - 0.5)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Reset zoom"
          onClick={() => setZoom(1)}
        >
          {zoom * 100}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom === 3}
          onClick={() => setZoom(zoom + 0.5)}
        >
          +
        </button>
      </div>
      <div className="estate-scroll" tabIndex={0} aria-label="Floor plan">
        <div style={{ width: zoom * 100 + "%" }}>
          {demo ? (
            <svg
              viewBox="0 0 500 300"
              role="img"
              aria-label={unit.name + " illustrative layout"}
            >
              <rect
                x="15"
                y="15"
                width="470"
                height="270"
                fill="#fffdf7"
                stroke="#213d46"
                strokeWidth="5"
              />
              <path fill="#dde9e2" d="M18 18H270V63H18Z" />
              <path
                d="M15 64H270M270 15V285M15 200H126M164 200H270M145 200V285"
                stroke="#213d46"
                strokeWidth="4"
                fill="none"
              />
              {Array.from({ length: rooms }, (_, i) => (
                <g
                  key={i}
                  transform={`translate(270 ${15 + (i * 270) / rooms})`}
                >
                  <path d="M0 0H215" stroke="#213d46" strokeWidth="4" />
                  <rect
                    x="142"
                    y="9"
                    width="62"
                    height="54"
                    rx="4"
                    fill="#ebdfcf"
                  />
                  <text x="65" y={135 / rooms}>
                    Bedroom {i + 1}
                  </text>
                </g>
              ))}
              <text x="142" y="42">
                Balcony
              </text>
              <text x="142" y="135">
                Living &amp; dining
              </text>
              <text x="80" y="245">
                Kitchen
              </text>
              <text x="206" y="245">
                Bath
              </text>
            </svg>
          ) : src && !broken ? (
            <img
              src={src}
              referrerPolicy="no-referrer"
              alt={unit.name + " floor plan"}
              onError={() => failed(true)}
            />
          ) : (
            <p>Contact us for the floor plan.</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function PropertySite({
  data,
  title,
  description,
  image,
  action,
  enquire,
  demo = false,
}: {
  data: PropertyData;
  title: string;
  description?: string;
  image?: string;
  action: string;
  enquire: (unit?: string) => void;
  demo?: boolean;
}) {
  const units = (Array.isArray(data.units) ? data.units : [])
    .filter((u) => typeof u?.name === "string" && u.name.trim())
    .slice(0, 12);
  const [index, pick] = useState(0),
    [compare, setCompare] = useState([0, 1]),
    [play, start] = useState(false);
  const current = units[index] || units[0],
    video = tour(data.video),
    collection = data.layout === "collection";
  const photo =
    media(image) || "/images/case-studies/photography/real-estate-agency.jpg";
  const rows = (Object.keys(fields) as (keyof Unit)[]).filter(
    (k) => k !== "name" && k !== "plan",
  );
  return (
    <div
      className={"estate " + (collection ? "estate-dark" : "estate-blue")}
      id="hero"
    >
      <div className="estate-cover">
        <img
          src={photo}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => (e.currentTarget.style.visibility = "hidden")}
        />
        <div className="estate-wrap estate-grid">
          <div>
            {demo && <small>Illustrative project · Sample data</small>}
            <h1>{title}</h1>
            {description && <p>{description}</p>}
            <div className="estate-actions">
              <button type="button" onClick={() => enquire(current?.name)}>
                {action} ↗
              </button>
              {current && (
                <button
                  type="button"
                  onClick={(e) =>
                    e.currentTarget
                      .closest(".estate")
                      ?.querySelector(".estate-units")
                      ?.scrollIntoView({ block: "start" })
                  }
                >
                  Explore layouts ↓
                </button>
              )}
            </div>
          </div>
          {current && !collection && (
            <aside>
              <h3>{current.name}</h3>
              <dl>
                {rows.map(
                  (k) =>
                    current[k] && (
                      <div key={k}>
                        <dt>{fields[k]}</dt>
                        <dd>{current[k]}</dd>
                      </div>
                    ),
                )}
              </dl>
            </aside>
          )}
        </div>
      </div>
      {current && (
        <div className="estate-wrap estate-units">
          <h2>Floor plans</h2>
          <div className="estate-options">
            {units.map((u, i) => (
              <button
                type="button"
                key={i}
                aria-pressed={u === current}
                onClick={() => pick(i)}
              >
                {u.name}
              </button>
            ))}
          </div>
          <div className="estate-grid">
            <Floor key={index + current.plan} unit={current} demo={demo} />
            <div>
              <h3>{current.name}</h3>
              <p>
                {[current.location, current.area, current.price]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <button type="button" onClick={() => enquire(current.name)}>
                Enquire about {current.name} ↗
              </button>
            </div>
          </div>
          {units.length > 1 && (
            <>
              <h2>Compare properties</h2>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Details</th>
                    {[0, 1].map((i) => (
                      <th key={i}>
                        <select
                          aria-label={"Property " + (i + 1)}
                          value={compare[i]}
                          onChange={(e) => {
                            const n = Number(e.target.value),
                              other =
                                compare[1 - i] === n
                                  ? compare[i]
                                  : compare[1 - i];
                            setCompare(i ? [other, n] : [n, other]);
                          }}
                        >
                          {units.map((u, j) => (
                            <option key={j} value={j}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((k) => (
                    <tr key={k}>
                      <th scope="row">{fields[k]}</th>
                      {compare.map((i) => (
                        <td key={i}>{units[i]?.[k] || "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
      {video && (
        <div className="estate-wrap estate-video">
          <h2>Video tour</h2>
          {!play ? (
            <button type="button" onClick={() => start(true)}>
              ▶ Load video tour
            </button>
          ) : video.embed ? (
            <iframe
              title="Property video tour"
              allowFullScreen
              src={video.src}
            />
          ) : (
            <video controls playsInline src={video.src} poster={photo} />
          )}
        </div>
      )}
    </div>
  );
}
