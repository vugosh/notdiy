import Link from "next/link";
import { bookingsOpen } from "@/lib/launch-status";

const steps = [
  ["Show us what needs fixing", "Describe the problem and add a photo or short video. No need to set a price."],
  ["Compare up to 3 estimates", "Local handymen offer a price range, explain what’s included, and suggest a time."],
  ["Choose your handyman", "Choose the estimate that suits your repair. Once the booking is confirmed, contact your handyman to arrange the visit."],
  ["Agree on the price. Get it fixed.", "The handyman checks the job on site. Agree on the final price before work starts, then pay them directly after the repair."],
];
export default function Home() {
  const open = bookingsOpen();
  return <div className="home">
    <section className="hero shell">
      <div className="hero-copy"><h1>Small repairs.<br /><span>One less thing to do.</span></h1><p className="hero-description">A loose cabinet hinge. A door that won’t close. Find local help for the little things around your home.</p><div className="hero-actions"><Link className="button" href="/request">Post a repair <span aria-hidden="true">→</span></Link><Link className="button button-secondary" href="/track">View my request</Link></div><p className="hero-note"><span aria-hidden="true">✓</span> Free for customers. Pay your handyman directly.</p></div>
      <div className="home-illustration" role="img" aria-label="Small repair examples: door adjustments, cabinet hinges, shelves and assembly, wall patches, drawer repairs, towel bars and hooks, curtains and blinds, and caulking touch-ups">
        <div className="illustration-grid" /><svg viewBox="0 0 420 360" fill="none" aria-hidden="true"><path d="M72 164L210 48L348 164" stroke="#24342D" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/><path d="M101 146V304H319V146" fill="#fff" stroke="#24342D" strokeWidth="8" strokeLinejoin="round"/><rect x="185" y="217" width="55" height="87" rx="5" fill="#F8E9DA" stroke="#24342D" strokeWidth="6"/><circle cx="224" cy="260" r="4" fill="#24342D"/><rect x="131" y="180" width="40" height="43" rx="4" fill="#DFEDE7" stroke="#24342D" strokeWidth="6"/><path d="M151 182V221M133 202H170" stroke="#24342D" strokeWidth="4"/><circle cx="291" cy="267" r="48" fill="#C64B25"/><path d="M270 268L285 282L312 252" stroke="white" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/><path d="M75 310H345" stroke="#24342D" strokeWidth="6" strokeLinecap="round"/></svg>
        {["Door adjustments","Cabinet hinges","Shelves & assembly","Wall patches","Drawer repairs","Towel bars & hooks","Curtains & blinds","Caulking touch-ups"].map((label,i)=><span key={label} className={`repair-chip repair-label-${i+1}`}><svg className="repair-label-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={["M6 18 18 6M6 6h12v12","m5 12 4 4L19 6","M12 5v14M5 12h14","M12 5v14M5 12h14","M4 12h16M8 8l-4 4 4 4m8-8 4 4-4 4","m5 12 4 4L19 6","M6 18 18 6M6 6h12v12","m5 12 4 4L19 6"][i]}/></svg>{label}</span>)}<span className="illustration-caption">A little fix goes a long way.</span>
      </div>
    </section>
    <div className="value-strip"><div className="shell"><p><span aria-hidden="true">01</span> Describe it. Don’t price it.</p><p><span aria-hidden="true">02</span> Compare local estimates.</p><p><span aria-hidden="true">03</span> Pay your handyman directly.</p></div></div>
    <section id="how-it-works" className="home-section shell"><div className="section-heading"><div><p className="eyebrow">From a small problem to a plan</p><h2>A simpler way to get it fixed.</h2></div><p>You bring the problem.<br />Local handymen bring the know-how.</p></div><ol className="steps-grid">{steps.map(([title,description],i)=><li key={title}><span className="step-number">0{i+1}</span><h3>{title}</h3><p>{description}</p></li>)}</ol></section>
    <section className="home-section shell two-column"><div><p className="eyebrow">The small stuff matters</p><h2>For the jobs that<br />keep getting put off.</h2><p className="section-lead">Show the problem clearly so a handyman can tell you how they can help.</p><Link className="text-link" href="/request">Tell us what needs fixing <span aria-hidden="true">→</span></Link></div><div className="repair-examples">{["Doors, handles & hinges","Cabinet adjustments","Shelves & wall mounting","Furniture assembly"].map((x,i)=><div key={x}><span className="example-icon" aria-hidden="true">{["↗","⌑","⊞","＋"][i]}</span><h3>{x}</h3></div>)}<p><Link className="text-link" href="/request">Something else? Describe your repair. <span aria-hidden="true">→</span></Link></p><p>Not for emergencies. For an immediate hazard, contact an appropriate emergency service.</p></div></section>

    <section className="home-section shell faq-section"><div><p className="eyebrow">A few useful answers</p><h2>Before you get started.</h2></div><div className="faq-list">
      <details><summary>Do customers pay NotDIY?</summary><p>No. Posting a repair, comparing estimates, and choosing a handyman are free. You pay your handyman directly after the repair.</p></details>
      <details><summary>Is the price range a fixed quote?</summary><p>No. It’s an estimate based on your description and photos. After inspecting the job, the handyman should give an exact price close to that range. Any increase needs a clear explanation and your approval before work starts.</p></details>
      <details><summary>When are my contact details shared?</summary><p>Your name, full address, phone number, and email stay hidden until the selected handyman’s booking fee is paid. Before that, handymen see your repair details and ZIP code. Keep personal details out of photos and descriptions.</p></details>
      <details><summary>Where does NotDIY work?</summary><p>{open ? "NotDIY serves small home repairs in Philadelphia and nearby suburbs. Use your ZIP code to find local help." : "You can post a repair now in Philadelphia and nearby suburbs. Handyman offers and selection are not available yet. Posting a request does not book a visit."}</p></details>
    </div></section>
  </div>;
}
