/**
 * Client-only “email selected” using the system mail client (mailto:).
 * Recipients are placed in BCC so addresses are not visible to each other.
 * A real product would POST to a backend that sends via SendGrid/SES instead.
 *
 * @param {{ email?: string }[]} rows
 * @param {{ listingTitle: string, subject?: string, body?: string }} opts
 */
export function openMailtoToApplicants(rows, { listingTitle, subject, body }) {
  const emails = rows.map((r) => r.email).filter(Boolean);
  if (emails.length === 0) {
    window.alert("No email addresses on file for the selected applications.");
    return;
  }

  const finalSubject = subject ?? `Regarding your application — ${listingTitle}`;
  const finalBody = body ?? `Dear applicant,\n\n\n\n— ${listingTitle}`;

  const params = new URLSearchParams();
  params.set("subject", finalSubject);
  params.set("body", finalBody);
  params.set("bcc", emails.join(","));

  const href = `mailto:?${params.toString()}`;
  if (href.length > 8000) {
    window.alert(
      "Email is too long for a mailto link. Use “Default (short)” template, fewer recipients, or Export CSV and mail merge.",
    );
    return;
  }

  window.location.href = href;
}
