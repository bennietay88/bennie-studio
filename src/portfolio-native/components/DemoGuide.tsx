import { Link, useParams } from "react-router-dom";
import { DEMO_PAGES } from "../data/flagshipSelection";

// One visitor question per destination, in each site's navigation order.
const guides: Record<string, string[]> = {
  "ledgerline-advisory": ["Your business review", "Compare bookkeeping, tax and advisory support.", "See how records become a monthly review.", "Choose a business stage and a topic for your call."],
  "aurelia-skin-studio": ["Plan a studio visit", "Compare appointments and session lengths.", "Explore your first visit and aftercare questions.", "Pick your preferred consultation time."],
  "harbor-law-partners": ["Approaching the firm", "Find the practice area that fits your question.", "Understand conflict checks, scope and fees.", "Prepare a general enquiry without confidential details."],
  "renovation-consultation-funnel": ["Planning a renovation", "Decide which rooms need a new layout and which only need finishes.", "Compare kitchen storage, lighting and circulation in the finished spaces.", "Bring a floor plan, target budget and preferred move-in date."],
  "professional-service-consultation-funnel": ["Preparing for an advisory call", "Identify the decision your team needs to make.", "See how we turn a first conversation into a set of priorities.", "Outline the deadline and who needs to be involved."],
  "clinic-booking-funnel": ["Your first appointment", "Compare routine checks with appointments for a specific concern.", "See what to expect from check-in through the consultation.", "Choose the type of visit and a convenient time."],
  "citrine-neighbourhood-cafe": ["Plan a café stop", "Pair your coffee with something from the kitchen.", "Check opening hours and plan your route before heading over."],
  "northstar-learning-academy": ["Finding the right class", "Compare subjects and levels against your child's current school year.", "Choose a trial and tell us what your child would like to practise."],
  "bloom-and-root-florist": ["Sending flowers", "Choose a colour palette for the occasion and check the bouquet price.", "Review quantities and the order total before arranging delivery."],
  "kinfolk-property-group": ["Shortlisting a home", "Narrow the search by neighbourhood and budget.", "Compare the floor area and bedroom count with your everyday needs.", "Pick a viewing time and note any questions about the property."],
  "form-and-field-architecture": ["From site to studio", "Look at how daylight and privacy shape each floor plan.", "Follow a brief from site analysis to the choice of materials.", "Meet the practice behind the drawings.", "Share the site location, scope and intended construction date."],
  "solace-physiotherapy": ["Planning your care", "Start with the activity you want to return to.", "Find out what to wear and how to prepare for an assessment.", "Compare practitioner interests and areas of focus.", "Select a preferred appointment window."],
  "arcana-creative-agency": ["Building a creative brief", "See how an identity carries through from the first mark to a campaign.", "Decide whether you need positioning, a new identity or a launch campaign.", "Get to know the team’s approach to feedback and collaboration.", "Bring a launch date, an audience and one thing you want them to do."],
  "the-willow-house": ["Before you arrive", "Compare sleeping arrangements and space for your group.", "Check the arrival details and what to pack.", "Have your travel dates and guest count ready."],
  "forge-industrial-solutions": ["Scoping a production run", "Match your materials and tolerances to a fabrication process.", "Review examples of production and installation work.", "Prepare the quantities, drawing revision and delivery window."],
  "peak-performance-studio": ["Your training plan", "Find a session that fits your goals and available days.", "Learn how coaches manage progression and recovery.", "Choose a time to try your first session."],
  "vaultcloud-saas": ["Design your first workflow", "Explore how a request moves from intake to approval.", "Compare handoffs across teams and identify who signs off.", "Pick one recurring task to walk through in a product demo."],
  "copperline-automotive": ["Before drop-off", "Match a routine service or repair to your vehicle.", "See what happens between inspection and collection.", "Have your model, mileage and preferred date ready."],
  "little-makers-lab": ["A first day of making", "Choose a project based on age and interests.", "Check what to bring and how collection works.", "Choose a workshop and preferred session."],
  "terra-landscape-works": ["Getting to know your garden", "Compare planting and seating ideas for spaces of different sizes.", "Decide whether you need a planting plan, installation or ongoing care.", "Note the garden size, sun exposure and access for equipment."]
};

export function DemoGuide({id}: {id:string}) {
  const {view="home"} = useParams();
  const pages = DEMO_PAGES[id];
  const guide = guides[id];
  if (!guide || !pages) return null;
  return <section className="demo-guide" aria-label={guide[0]}>
    <div>
      <h2>{guide[0]}</h2>
      <p>{view==="home" ? "Explore the site" : guide[pages.indexOf(view)]}</p>
    </div>
    <nav aria-label="Related pages">
      {pages.map((page,i)=>page===view ? null :
        <Link key={page} to={"/portfolio/demo/"+id+(i?"/"+page:"")}>
          <strong>{page.replaceAll("-"," ")} <span aria-hidden>↗</span></strong>
          {i>0 && <span>{guide[i]}</span>}
        </Link>)}
    </nav>
  </section>;
}
