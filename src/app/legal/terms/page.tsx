import { LegalPage } from "@/components/legal";

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" updated="[date]">
      <p>These terms are an agreement between [legal name of the Drevark operator] (&quot;we&quot;) and the company that creates a Drevark workspace (&quot;you&quot;). The person signing up confirms they may bind that company.</p>
      <h2>Trial and subscription</h2>
      <p>New workspaces start with a free [14]-day trial. After the trial, or if a subscription lapses, your workspace becomes read-only: you can still see and export your data but not change it. Plans, prices and seat limits are shown in the app; fees are billed [monthly/annually] in advance and are [non-refundable except where required by law]. We will give [30] days&apos; notice of price changes.</p>
      <h2>Your data</h2>
      <p>You own the data you put into Drevark. You grant us the rights needed to host and process it to provide the service. You are responsible for having the right to collect the personal information you enter about your clients and staff, and for telling them how it is used. You can export your data at any time and for [30] days after cancellation.</p>
      <h2>Acceptable use</h2>
      <ul><li>Keep sign-ins to the people they belong to; you are responsible for activity under your users&apos; accounts.</li><li>No attempts to access other companies&apos; workspaces, test our security without written permission, or overload the service.</li><li>No unlawful content or use.</li></ul>
      <h2>Availability and support</h2>
      <p>We aim for the service to be available [99.5%] of each month, excluding announced maintenance. Support: [email], [hours]. Offline mode on mobile devices is provided as a convenience; changes made offline are saved when the device reconnects.</p>
      <h2>Liability</h2>
      <p>The service is provided &quot;as is&quot; to the extent permitted by law. Our total liability is limited to the fees you paid in the [12] months before the claim; neither party is liable for indirect or consequential losses (such as lost profits). Drevark helps you calculate prices, taxes and margins, but you remain responsible for your quotes, invoices and tax filings.</p>
      <h2>Ending the agreement</h2>
      <p>You may cancel at any time; the subscription ends at the close of the paid period. We may suspend a workspace for non-payment or a serious breach after notice where reasonable.</p>
      <h2>General</h2>
      <p>These terms are governed by the laws of British Columbia and the federal laws of Canada applicable there; the courts of [Vancouver], British Columbia have jurisdiction. We may update these terms with [30] days&apos; notice for material changes.</p>
    </LegalPage>
  );
}
