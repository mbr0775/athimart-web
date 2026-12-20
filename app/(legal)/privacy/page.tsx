import type { Metadata } from "next";
import Link from "@/components/navigation/navigation-link";
import { getPrivacyContact, legalBusiness } from "@/lib/legal/privacy-contact";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How AthiMart Customer and AthiMart Seller use personal information and handle privacy requests.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  const email = getPrivacyContact();

  return (
    <>
      <h1>Privacy Policy</h1>
      <p>Last updated: 20 December 2026.</p>
      <p>
        This policy applies to the AthiMart marketplace at www.athimart.com and to the
        AthiMart Customer and AthiMart Seller apps operated by AthiMart.
      </p>
      <h2>Who is responsible for your information</h2>
      <p>
        {legalBusiness.name} is the controller of the personal information described in this policy.
        Our headquarters is at {legalBusiness.address}. For privacy questions, account deletion,
        or data protection requests, email <a href={`mailto:${email}`}>{email}</a>.
        Do not send passwords or verification codes.
      </p>
      <h2>Information we collect and use</h2>
      <ul>
        <li><strong>Accounts.</strong> Email, profile details, and sign-in information are used to create and protect your account. If you choose Google sign-in, we receive account information such as your name and email from Google.</li>
        <li><strong>Orders and delivery.</strong> Contact details, delivery addresses, cart and order information are used to process purchases, arrange delivery, and resolve order issues.</li>
        <li><strong>Seller activity.</strong> Seller application and shop details, product listings, photos you select, inventory, and order activity are used to review seller access and operate the seller workspace.</li>
        <li><strong>Marketplace activity.</strong> Posts, comments, messages, reports, and appeal submissions are used to provide the features you use and respond to support or moderation requests.</li>
        <li><strong>Technical information.</strong> Session cookies keep you signed in. When Google Analytics is enabled on the website, it records information such as pages visited, device and browser information, and interactions. The seller app opens the seller website inside the app.</li>
      </ul>
      <h2>Optional analytics and your choices</h2>
      <p>
        Google Analytics is loaded only after you choose “Accept analytics”. Choosing “Reject optional”
        keeps it off. Use “Privacy choices” on any page to change your decision. Withdrawing permission
        stops future analytics collection and clears accessible Google Analytics cookies on this website;
        it does not erase information already received by Google. Turning analytics off reloads the page.
        We remember your choice on this browser for up to 180 days. Essential sign-in and preference
        storage continues to work when optional analytics is rejected.
      </p>
      <h2>Who receives information</h2>
      <p>
        We use Supabase for account authentication, data and file storage, and Vercel to host the website.
        Google receives information when you use Google sign-in or access website pages with Google Analytics enabled.
        Sellers and delivery partners receive the order and contact details they need to fulfill an order.
        Shop profiles, listings and public posts can be visible to other users. Conversation participants can read messages
        sent to them, and authorized staff may review submissions to resolve reports or provide support.
      </p>
      <h2>Security and retention</h2>
      <p>
        AthiMart uses HTTPS, authenticated sessions and role-based access to restrict access to account and seller information.
        We keep records as needed to operate your account and fulfill orders. After account deletion, some order and transaction
        records may be retained where needed for legal obligations, dispute resolution, security or fraud prevention.
      </p>
      <h2>Why we process information</h2>
      <p>
        Where the GDPR applies, account administration, purchases, delivery and requested support
        are processed as needed to perform our contract with you or take steps you request before
        a contract. Legal record keeping is based on applicable legal obligations. Protecting accounts,
        preventing fraud and responding to abuse are based on legitimate interests, subject to your
        rights and the required balancing of those interests. Where consent is required for optional
        tracking or other optional processing, you may withdraw it without affecting earlier lawful processing.
      </p>
      <h2>International processing</h2>
      <p>
        Athimart operates from Sri Lanka. Our service providers may process information in other countries.
        Where European data protection law requires safeguards for transfers outside the European Economic Area,
        appropriate transfer arrangements must be in place, such as applicable adequacy decisions or standard
        contractual clauses. Contact us to ask where your information is processed and obtain information about
        the safeguards applicable to your data.
      </p>
      <h2>Access, correction and deletion</h2>
      <p>
        You can update your profile from your account. To close your account and request deletion of associated data,
        follow the <Link href="/account-deletion">account deletion instructions</Link>.
        {email && <> For privacy questions or to request access or correction, email <a href={`mailto:${email}`}>{email}</a>.</>}
      </p>
      <h2>Your European data protection rights</h2>
      <p>
        Where applicable, you may request access to your information, correction, erasure, restriction,
        or a portable copy, and object to processing based on legitimate interests. These rights are
        subject to the conditions and exceptions in applicable law. You may also complain to your local
        data protection authority. Send requests to <a href={`mailto:${email}`}>{email}</a>.
        We may need to verify your identity. GDPR requests are normally answered within one month;
        if a lawful extension is necessary, we will explain it within that first month.
      </p>
    </>
  );
}
