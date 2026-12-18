import { LegalPage } from "@/components/legal";

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="[date]">
      <p>[Legal name of the Drevark operator] (&quot;we&quot;) provides Drevark, field-service software used by HVAC, plumbing and mechanical contractors (&quot;customers&quot;). This policy explains how we handle personal information under Canada&apos;s PIPEDA and British Columbia&apos;s Personal Information Protection Act (PIPA).</p>
      <h2>Two kinds of information</h2>
      <ul>
        <li><b>Account information</b> about the people at our customers who use Drevark (name, work email, role, sign-in times). We are responsible for this.</li>
        <li><b>Customer data</b> that a contractor enters about its own clients, sites, equipment and jobs (for example a property manager&apos;s name and phone number, building access notes, photos). The contractor controls this data and decides why it is collected; we process it only to provide the service, on their instructions.</li>
      </ul>
      <h2>What we use it for</h2>
      <ul><li>Running the service: sign-in, scheduling, quotes, invoices, the customer portal, notifications.</li><li>Security: audit log, preventing misuse, investigating incidents.</li><li>Support and service messages (not marketing without consent).</li></ul>
      <p>We do not sell personal information. We do not use customer data to train AI models. If an AI feature is switched on by a contractor, the text it works on is sent to [AI provider] only to produce the requested result.</p>
      <h2>Where it is stored</h2>
      <p>Data is stored in [Canada — data-centre provider and region]. Backups are kept in [location] for [30] days. Some service providers we use may process data outside Canada: [list — e.g. email delivery provider, payment processor]; they are bound by contract to protect it.</p>
      <h2>Keeping it separate and safe</h2>
      <p>Each contractor&apos;s data is kept in its own isolated workspace, enforced by the database itself, so one company cannot see another&apos;s data. Connections are encrypted (HTTPS); passwords are stored as one-way hashes; access within a company follows the roles and permissions its administrator sets.</p>
      <h2>How long we keep it</h2>
      <p>While the contractor&apos;s subscription is active. After cancellation the contractor can export its data for [30] days; we then delete it, and backups expire within a further [30] days, unless the law requires us to keep it longer.</p>
      <h2>Your rights</h2>
      <p>You may ask to see or correct personal information about you, or withdraw consent where consent is the basis. If your information was entered by a contractor (for example you are their client), please contact that contractor first; we will help them respond. Privacy questions or complaints: [Privacy Officer name], [email], [mailing address]. You may also contact the Office of the Information and Privacy Commissioner for British Columbia or the Office of the Privacy Commissioner of Canada.</p>
      <h2>Breaches</h2>
      <p>If a breach creates a real risk of significant harm, we will notify affected contractors and, where required, individuals and the Privacy Commissioner without unreasonable delay.</p>
    </LegalPage>
  );
}
