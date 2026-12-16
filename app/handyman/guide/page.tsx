import Link from "next/link";

export const metadata = {
  title: "How NotDIY works for handymen",
  description: "From setting up your account to sending estimates, arranging visits, and getting paid directly by customers.",
};

export default function HandymanGuide() {
  return <div className="nd handyman-guide">
    <p className="eyebrow">Your handyman guide</p><h1>From a small job to a job done.</h1>
    <p>Use this guide whenever you need a reminder of what to do next.</p>
    <div className="guide-summary"><span>Free to send offers</span><span>$10 when selected</span><span>Customer pays you directly</span></div>
    <ol className="guide-steps">
      <li><div><h2>Get your account ready</h2><p>In Settings, enter your repair skills and service ZIP codes, then add a payment card and accept the booking-fee authorization. Adding your card does not charge you.</p><Link href="/handyman/billing">Open settings →</Link></div></li>
      <li><div><h2>Find a repair you can help with</h2><p>Choose Find jobs and search by ZIP code and travel distance. Review the description, photos, and videos. Before booking, you see the repair information and ZIP code; the customer’s name, full address, and contact details stay private.</p><Link href="/repair-jobs">Find nearby jobs →</Link></div></li>
      <li><div><h2>Send a clear, free estimate</h2><p>Give an estimated price range. Add helpful notes about the work, materials, or availability. Estimates remain available for seven days. A customer can compare up to three offers. Sending an offer is free.</p></div></li>
      <li><div><h2>When you’re selected, arrange the visit</h2><p>NotDIY charges your saved card a flat $10 when the customer selects your offer. Only the repair address unlocks after payment succeeds. Phone numbers and emails stay private. Open My bookings and use booking messages to arrange access and timing. If payment needs attention, follow the prompt in your booking.</p><Link href="/handyman/dashboard">View my bookings →</Link></div></li>
      <li><div><h2>Inspect and agree on the final price</h2><p>Check the job on site and give an exact price close to your estimated range. Explain any increase and get the customer’s approval before starting. The customer pays you directly after the repair; NotDIY does not collect the repair payment.</p></div></li>
      <li><div><h2>Keep the booking up to date</h2><p>Mark the job complete in My bookings so the customer can confirm it. For a change of plans, use the booking’s reschedule or cancellation options. Rescheduling needs both parties’ agreement. Cancellation does not automatically refund the $10 fee; submit a refund request with a clear explanation for review.</p><Link href="/booking-policy">Read cancellation and refund rules →</Link></div></li>
    </ol>
    <div className="nd-card"><h2>Need help with a booking?</h2><p>Use Report a problem in the booking, or <a href="mailto:vugosh@gmail.com">contact NotDIY support</a>. Keep private customer details out of public repair descriptions and photos.</p></div>
  </div>;
}
