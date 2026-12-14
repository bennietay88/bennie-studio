import { useState } from "react";
import { trackEvent } from "../utils/analytics";

type Mode = "design" | "advisory" | "dental";
const journeys = {
  design: { label: "Project type", question: "Approximate project budget", options: ["Below RM50,000", "RM50,000–100,000", "Above RM100,000", "Not decided"], action: "Preview consultation request" },
  advisory: { label: "Advisory topic", question: "Business stage", options: ["Starting out", "Growing business", "Established business", "Planning a transition"], action: "Preview consultation request" },
  dental: { label: "Treatment interest", question: "Preferred time (illustrative)", options: ["Weekday morning", "Weekday afternoon", "Saturday morning"], action: "Preview appointment request" }
};
export function DemoRequest({ project, mode, services }: { project: string; mode: Mode; services: string[] }) {
  const config = journeys[mode];
  const [service, setService] = useState("");
  const [choice, setChoice] = useState("");
  const [complete, setComplete] = useState(false);
  return <section aria-label="Simulated request" style={{maxWidth: 620, padding: "24px", border: "1px solid currentColor", margin: "24px 0"}}>
    <p style={{fontSize: 12, fontWeight: 700, marginBottom: 14}}>DEMO ONLY · NO PERSONAL DATA OR REAL TRANSACTIONS</p>
    {complete ? <div role="status">
      <h2 style={{fontSize: 24, marginBottom: 12}}>Preview complete</h2>
      <p>{service} · {choice}</p>
      <p>No request was sent and no appointment was reserved. These choices are not saved.</p>
      <button type="button" className="flagship__button" onClick={() => {setComplete(false);setService("");setChoice("");}}>Try again</button>
    </div> : <form onSubmit={event => {event.preventDefault(); if (!service || !choice) return;setComplete(true);trackEvent("demo_journey_completed",{project,mode});}} style={{display:"grid",gap:16}}>
      <label style={{display:"grid",gap:6}}>{config.label}
        <select required value={service} onChange={event=>setService(event.target.value)} style={{padding:12,background:"#fff",color:"#181818",border:"1px solid #777"}}>
          <option value="">Select an option</option>{services.map(item=><option key={item}>{item}</option>)}
        </select>
      </label>
      <label style={{display:"grid",gap:6}}>{config.question}
        <select required value={choice} onChange={event=>setChoice(event.target.value)} style={{padding:12,background:"#fff",color:"#181818",border:"1px solid #777"}}>
          <option value="">Select an option</option>{config.options.map(item=><option key={item}>{item}</option>)}
        </select>
      </label>
      <button type="submit" className="flagship__button">{config.action}</button>
    </form>}
  </section>;
}
