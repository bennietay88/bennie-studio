import React from "react";
import {
  createSpecialistNicheExperience,
  normaliseSpecialistNicheExperience,
  type SpecialistEntry,
  type SpecialistNicheExperience,
  type SpecialistNicheKind,
  type SpecialistPerson,
} from "./model";

type Props = {
  value?: SpecialistNicheExperience;
  save: (value: SpecialistNicheExperience) => void;
};

const updateEntry = (rows: SpecialistEntry[], index: number, patch: Partial<SpecialistEntry>) =>
  rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row);

function EntryList({
  title,
  rows,
  onChange,
}: {
  title: string;
  rows: SpecialistEntry[];
  onChange: (rows: SpecialistEntry[]) => void;
}) {
  return (
    <fieldset className="space-y-3 rounded-xl border border-slate-200 p-3">
      <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-600">{title}</legend>
      {rows.map((row, index) => (
        <div key={index} className="grid gap-2 rounded-lg bg-slate-50 p-3">
          <input aria-label={title + " item " + (index + 1) + " title"} className="w-full rounded-md border bg-white p-2 text-sm" placeholder="Title" maxLength={120} value={row.title} onChange={(event) => onChange(updateEntry(rows, index, { title: event.target.value }))} />
          <textarea aria-label={title + " item " + (index + 1) + " description"} className="w-full rounded-md border bg-white p-2 text-sm" placeholder="Description" maxLength={500} rows={2} value={row.description} onChange={(event) => onChange(updateEntry(rows, index, { description: event.target.value }))} />
          <input aria-label={title + " item " + (index + 1) + " detail"} className="w-full rounded-md border bg-white p-2 text-sm" placeholder="Optional detail, level, price or status" maxLength={100} value={row.meta || ""} onChange={(event) => onChange(updateEntry(rows, index, { meta: event.target.value }))} />
          <input aria-label={title + " item " + (index + 1) + " image"} className="w-full rounded-md border bg-white p-2 text-sm" placeholder="Optional HTTPS image URL" maxLength={1000} value={row.imageUrl || ""} onChange={(event) => onChange(updateEntry(rows, index, { imageUrl: event.target.value }))} />
          <button type="button" className="justify-self-start text-xs font-semibold text-rose-700" onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}>Remove item</button>
        </div>
      ))}
      {rows.length < 12 && (
        <button type="button" className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700" onClick={() => onChange([...rows, { title: "", description: "", meta: "", imageUrl: "" }])}>+ Add item</button>
      )}
      {!rows.length && <p className="text-xs text-slate-500">No items added yet. Empty sections stay hidden on the website.</p>}
    </fieldset>
  );
}

export function SpecialistNicheEditor({ value, save }: Props) {
  const data = normaliseSpecialistNicheExperience(value) || createSpecialistNicheExperience("clinic", "the business");
  const update = (patch: Partial<SpecialistNicheExperience>) => save({ ...data, ...patch });
  const people = data.people;
  const updatePerson = (index: number, patch: Partial<SpecialistPerson>) =>
    update({ people: people.map((person, personIndex) => personIndex === index ? { ...person, ...patch } : person) });
  const peopleLabel: Record<SpecialistNicheKind, string> = {
    clinic: "Practitioner",
    contractor: "Team member",
    education: "Educator",
    restaurant: "Team member",
    law: "Legal professional",
  };
  return (
    <div className="space-y-4 rounded-2xl border border-indigo-100 bg-white p-4">
      <div>
        <p className="text-sm font-bold text-slate-900">Specialist {data.kind.replace("_", " ")} experience</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">Edit the specialist content below. Only information you enter here will appear; no credentials, reviews, prices or project results are invented.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          ["eyebrow", "Eyebrow"],
          ["title", "Heading"],
          ["primaryTitle", "Main section title"],
          ["secondaryTitle", "Secondary section title"],
          ["peopleTitle", "People section title"],
          ["actionLabel", "Call to action"],
        ] as const).map(([key, label]) => (
          <label key={key} className="space-y-1 text-xs font-semibold text-slate-600">
            {label}
            <input className="w-full rounded-md border border-slate-200 bg-white p-2 text-sm font-normal text-slate-900" value={data[key]} maxLength={key === "title" ? 140 : 100} onChange={(event) => update({ [key]: event.target.value } as Partial<SpecialistNicheExperience>)} />
          </label>
        ))}
      </div>
      <label className="block space-y-1 text-xs font-semibold text-slate-600">
        Intro
        <textarea rows={3} maxLength={500} className="w-full rounded-md border border-slate-200 bg-white p-2 text-sm font-normal text-slate-900" value={data.intro} onChange={(event) => update({ intro: event.target.value })} />
      </label>
      <EntryList title={data.primaryTitle || "Main items"} rows={data.primaryItems} onChange={(primaryItems) => update({ primaryItems })} />
      <EntryList title={data.secondaryTitle || "Additional items"} rows={data.secondaryItems} onChange={(secondaryItems) => update({ secondaryItems })} />
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-3">
        <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-600">{data.peopleTitle}</legend>
        {people.map((person, index) => (
          <div key={index} className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
            <input aria-label={peopleLabel[data.kind] + " name"} className="rounded-md border bg-white p-2 text-sm" placeholder="Name" maxLength={100} value={person.name} onChange={(event) => updatePerson(index, { name: event.target.value })} />
            <input aria-label={peopleLabel[data.kind] + " role"} className="rounded-md border bg-white p-2 text-sm" placeholder="Role" maxLength={100} value={person.role} onChange={(event) => updatePerson(index, { role: event.target.value })} />
            <input aria-label={peopleLabel[data.kind] + " credentials"} className="rounded-md border bg-white p-2 text-sm sm:col-span-2" placeholder="Optional credentials or profile detail (verified by the business)" maxLength={240} value={person.credentials || ""} onChange={(event) => updatePerson(index, { credentials: event.target.value })} />
            <input aria-label={peopleLabel[data.kind] + " image"} className="rounded-md border bg-white p-2 text-sm sm:col-span-2" placeholder="Optional HTTPS image URL" maxLength={1000} value={person.imageUrl || ""} onChange={(event) => updatePerson(index, { imageUrl: event.target.value })} />
            <button type="button" className="justify-self-start text-xs font-semibold text-rose-700" onClick={() => update({ people: people.filter((_, rowIndex) => rowIndex !== index) })}>Remove person</button>
          </div>
        ))}
        {people.length < 8 && <button type="button" className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700" onClick={() => update({ people: [...people, { name: "", role: "", credentials: "", imageUrl: "" }] })}>+ Add person</button>}
        {!people.length && <p className="text-xs text-slate-500">Add real team members only. This section is hidden until populated.</p>}
      </fieldset>
    </div>
  );
}
