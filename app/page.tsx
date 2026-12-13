import Link from "next/link";
import OpenRepairs from "@/components/OpenRepairs";
import { bookingsOpen } from "@/lib/launch-status";

const steps = [
  ["Show what needs fixing", "Describe the issue and add a photo or short video. You don’t need to know the solution or set a price."],
  ["Choose local help", "Compare up to 3 estimates. See the price range, what’s included, and the proposed visit time. Choose the handyman who suits you."],
  ["Get it off your list", "Your handyman checks the repair in person. Agree on the final price before work starts, then pay them directly when it’s done."],
];
export default function Home() {
  const open = bookingsOpen();
  return <div className="home">
    <section className="hero shell">
      <div className="hero-copy"><h1>Small repairs.<br /><span>Off your mind.</span></h1><p className="hero-description">That sticking door. The loose cabinet hinge. Little problems can sit for months and start to feel big. Describe yours and find local help to get it fixed.</p><div className="hero-actions"><Link className="button" href="/request">Post a repair <span aria-hidden="true">→</span></Link><Link className="button button-secondary" href="/track">View my request</Link></div><p className="hero-note"><span aria-hidden="true">✓</span> Free for customers. Pay your handyman directly.</p></div>
      <div className="home-illustration" role="group" aria-label="Small repair examples: door adjustments, cabinet hinges, shelves and assembly, wall patches, drawer repairs, towel bars and hooks, curtains and blinds, and caulking touch-ups">
        <div className="illustration-grid" /><svg viewBox="0 0 420 360" fill="none" aria-hidden="true"><path d="M72 164L210 48L348 164" stroke="#24342D" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/><path d="M101 146V304H319V146" fill="#fff" stroke="#24342D" strokeWidth="8" strokeLinejoin="round"/><rect x="185" y="217" width="55" height="87" rx="5" fill="#F8E9DA" stroke="#24342D" strokeWidth="6"/><circle cx="224" cy="260" r="4" fill="#24342D"/><rect x="131" y="180" width="40" height="43" rx="4" fill="#DFEDE7" stroke="#24342D" strokeWidth="6"/><path d="M151 182V221M133 202H170" stroke="#24342D" strokeWidth="4"/><circle cx="291" cy="267" r="48" fill="#C64B25"/><path d="M270 268L285 282L312 252" stroke="white" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/><path d="M75 310H345" stroke="#24342D" strokeWidth="6" strokeLinecap="round"/></svg>
        {["Door adjustments","Cabinet hinges","Shelves & assembly","Wall patches","Drawer repairs","Towel bars & hooks","Curtains & blinds","Caulking touch-ups"].map((label,i)=><span key={label} className={`repair-chip repair-label-${i+1}`}><svg className="repair-label-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={["M6 18 18 6M6 6h12v12","m5 12 4 4L19 6","M12 5v14M5 12h14","M12 5v14M5 12h14","M4 12h16M8 8l-4 4 4 4m8-8 4 4-4 4","m5 12 4 4L19 6","M6 18 18 6M6 6h12v12","m5 12 4 4L19 6"][i]}/></svg>{label}</span>)}<Link className="illustration-caption" href="/request">Something else? Describe your repair.</Link>
      </div>
    </section>
    <section id="how-it-works" className="home-section shell"><div className="section-heading"><div><p className="eyebrow">How it works</p><h2>One less thing on your list.</h2></div><p>No customer account. No need to set a price.<br /> Just tell us what needs fixing.</p></div><ol className="steps-grid">{steps.map(([title,description],i)=><li key={title}><span className="step-number">0{i+1}</span><h3>{title}</h3><p>{description}</p></li>)}</ol><div className="home-next-step"><Link className="button" href="/request">Describe your repair <span aria-hidden="true">→</span></Link><p>Free to post. Pay your handyman directly.</p></div></section>

    <section className="home-section shell faq-section"><div><p className="eyebrow">Good to know</p><h2>A few simple answers.</h2></div><div className="faq-list">
      <details><summary>Do customers pay NotDIY?</summary><p>No. Posting a repair, comparing estimates, and choosing a handyman are free. You pay your handyman directly after the repair.</p></details>
      <details><summary>Is the price range a fixed quote?</summary><p>No. It’s an estimate based on your description and photos. After inspecting the job, the handyman should give an exact price close to that range. Any increase needs a clear explanation and your approval before work starts.</p></details>
      <details><summary>When are my contact details shared?</summary><p>Handymen initially see only your repair details and ZIP code. Your name, full address, phone number, and email are shared with your chosen handyman once the booking is confirmed. Keep personal details out of photos and descriptions.</p></details>
      <details><summary>Where does NotDIY work?</summary><p>{open ? "Enter your ZIP code to connect with handymen who cover your area. Available estimates depend on nearby handymen." : "You can post a repair now. Handyman offers and selection are not available yet. Posting a request does not book a visit."}</p></details>
    </div></section>
    <OpenRepairs />
  </div>;
}
