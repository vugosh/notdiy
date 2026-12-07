import Link from "next/link";
import HandymanLoginForm from "@/components/HandymanLoginForm";
import HandymanSignupForm from "@/components/HandymanSignupForm";

export const metadata = {
  title: "For handymen | Join or sign in to NotDIY",
  description: "Find small repair jobs around Philadelphia. Learn how NotDIY works, create a free handyman account, or sign in.",
};

export default async function HandymanPage({ searchParams }: {
  searchParams: Promise<{ view?: string }>;
}) {
  const signup = (await searchParams).view === "signup";
  return <div className="home handyman-hub shell">
    <header className="hub-heading"><p className="eyebrow">For handymen · Philadelphia & nearby suburbs</p><h1>Small jobs.<br />Local opportunities.</h1><p>Everything you need to join NotDIY or manage your work, in one place.</p><a className="text-link" href="#account">{signup ? "Create your free account" : "Sign in or create an account"} <span aria-hidden="true">↓</span></a></header>
    <div className="hub-grid">
      <div className="hub-information">
        <section aria-labelledby="joining-heading"><h2 id="joining-heading">How to get started</h2><ol className="hub-steps">
          <li><strong>Create your free account</strong><p>Use your name and email. Confirm your email if prompted, then sign in.</p></li>
          <li><strong>Set up your service details</strong><p>Add your repair skills, service ZIP codes, and payment card in card and service settings. Adding a card does not charge the booking fee.</p></li>
          <li><strong>Send free estimates</strong><p>Review nearby repair descriptions, photos, and ZIP codes. Offer an estimated price range, explain the scope and materials, and suggest a visit time.</p></li>
          <li><strong>Get selected and arrange the visit</strong><p>When a customer selects you, NotDIY charges your card $10. Contact details unlock after payment succeeds.</p></li>
          <li><strong>Inspect, agree, and repair</strong><p>After checking the job on site, agree on an exact price close to your range before starting. Explain any increase and get the customer’s approval. The customer pays you directly after the repair.</p></li>
        </ol></section>
        <section className="fee-card" aria-labelledby="pricing-heading"><h2 id="pricing-heading">One simple booking fee</h2><div><strong>$0</strong><span>to join and send estimates</span></div><div><strong>$10</strong><span>when a customer selects you</span></div><p>No subscription. Cancellation does not automatically refund the fee; refund requests are reviewed.</p><Link href="/booking-policy">Read the full fee & refund policy →</Link></section>
        <section className="hub-workspace"><h2>Already signed in?</h2><p>Pick up where you left off.</p><nav aria-label="Handyman workspace"><Link href="/handyman/dashboard">My offers & bookings →</Link><Link href="/repair-jobs">Find nearby jobs →</Link><Link href="/handyman/billing">Card & service settings →</Link></nav></section>
      </div>
      <section id="account" className="hub-account" aria-label="Handyman account"><nav className="account-switch" aria-label="Choose sign in or signup"><Link href="/handyman?view=login#account" aria-current={!signup ? "page" : undefined}>Sign in</Link><Link href="/handyman?view=signup#account" aria-current={signup ? "page" : undefined}>Create account</Link></nav>{signup ? <HandymanSignupForm embedded /> : <HandymanLoginForm embedded />}</section>
    </div>
  </div>;
}
