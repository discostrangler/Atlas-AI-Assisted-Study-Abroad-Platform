import FeatureCard from "../components/FeatureCard";
import PageHero from "../components/PageHero";

function buildCards(name) {
  return [
    {
      title: "Discover and shortlist",
      text: `${name}, start by browsing programs, filtering them against your constraints, and narrowing the list into serious options.`,
    },
    {
      title: "Track real applications",
      text: "Applications, timeline, and documents are already implemented for applicants and should now sit behind applicant login only.",
    },
    {
      title: "Generate plans",
      text: "Planning can turn your current profile and applications into milestone-based next steps from one workspace.",
    },
  ];
}

export default function DashboardPage({ currentUser }) {
  const name = currentUser?.full_name?.split(" ")[0] || "Applicant";
  const cards = buildCards(name);

  return (
    <>
      <PageHero
        eyebrow="Applicant Home"
        title={
          <>
            Welcome back, <span className="atlas-wordmark bungee-regular">{name}</span>
          </>
        }
        summary="This is the applicant workspace. Discovery, shortlist, compare, applications, planning, and profile management now sit behind the applicant login instead of being exposed on the public landing view."
        actions={[
          { label: "Open applications", href: "/applications", variant: "button" },
          { label: "Go to planning", href: "/planning", variant: "button button-secondary" },
        ]}
      />

      <section className="feature-grid">
        {cards.map((card) => (
          <FeatureCard key={card.title} title={card.title} text={card.text} />
        ))}
      </section>
    </>
  );
}
