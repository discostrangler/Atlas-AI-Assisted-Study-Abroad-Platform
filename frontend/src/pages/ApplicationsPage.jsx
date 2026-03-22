import FeatureCard from "../components/FeatureCard";
import PageHero from "../components/PageHero";

export default function ApplicationsPage() {
  return (
    <>
      <PageHero
        eyebrow="Applications"
        title="Track the application lifecycle"
        summary="Use this page for application records, document status, milestones, and offer outcomes returned by the Django backend."
      />

      <section className="feature-grid">
        <FeatureCard title="Application list" text="Display in-progress and completed applications with clear stage markers." />
        <FeatureCard title="Timeline" text="Deadlines, reminders, and required steps can be grouped into a planning timeline." />
        <FeatureCard title="Offers and decisions" text="Acceptance, rejection, and pending decisions should be modeled as explicit backend states." />
      </section>
    </>
  );
}
