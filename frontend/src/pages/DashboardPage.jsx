import FeatureCard from "../components/FeatureCard";
import PageHero from "../components/PageHero";

const cards = [
  {
    title: "Frontend foundation",
    text: "Routing, layout, and starter screens are in place so feature work can start without revisiting the shell.",
  },
  {
    title: "Backend-ready structure",
    text: "This app now targets a Django backend with planning APIs and tracking flows split into dedicated backend modules.",
  },
  {
    title: "Feature-based growth",
    text: "Program discovery, shortlisting, planning, and application tracking can expand as isolated frontend modules.",
  },
];

export default function DashboardPage() {
  return (
    <>
      <PageHero
        eyebrow="Frontend Base"
        title={
          <>
            A React shell for <span className="atlas-wordmark bungee-regular">Atlas</span>
          </>
        }
        summary="Use this frontend with the Django backend to build study-abroad planning, requirement tracking, discovery, and deadline-aware application workflows."
        actions={[
          { label: "Explore discovery", href: "/discovery", variant: "button" },
          { label: "Open planning", href: "/planning", variant: "button button-secondary" },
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
