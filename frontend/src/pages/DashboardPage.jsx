import FeatureCard from "../components/FeatureCard";
import PageHero from "../components/PageHero";

const cards = [
  {
    title: "Frontend foundation",
    text: "Routing, layout, and starter screens are in place so feature work can start without revisiting the shell.",
  },
  {
    title: "Backend-ready structure",
    text: "This app is set up to consume a Django API cleanly once endpoints and auth are introduced.",
  },
  {
    title: "Feature-based growth",
    text: "Program discovery, shortlisting, and application tracking can expand as isolated frontend modules.",
  },
];

export default function DashboardPage() {
  return (
    <>
      <PageHero
        eyebrow="Frontend Base"
        title="A React shell for GradPilot"
        summary="Use this frontend as the client application for your future Django backend. The current version focuses on layout, routing, and a clean starting point."
        actions={[
          { label: "Explore discovery", href: "/discovery", variant: "button" },
          { label: "View applications", href: "/applications", variant: "button button-secondary" },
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
