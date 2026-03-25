import PageHero from "../components/PageHero";

export default function AccessDeniedPage({ currentUser }) {
  const role = currentUser?.role || "user";

  return (
    <>
      <PageHero
        eyebrow="Access Denied"
        title="This page is not available for your role"
        summary={`You are signed in as ${role}. The route you tried belongs to a different workspace.`}
      />

      <section className="empty-state">
        <h2>Role-based access is enforced</h2>
        <p>Use the tabs in your current workspace to navigate. Applicant, recruiter, and admin areas are now kept separate.</p>
      </section>
    </>
  );
}
