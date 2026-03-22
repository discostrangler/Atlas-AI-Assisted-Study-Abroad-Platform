import FeatureCard from "../components/FeatureCard";
import PageHero from "../components/PageHero";

export default function DiscoveryPage() {
  return (
    <>
      <PageHero
        eyebrow="Discovery"
        title="Program search and exploration"
        summary="Use this screen for searchable program listings, filters, program details, and saved actions backed by Django APIs."
      />

      <section className="feature-grid">
        <FeatureCard title="Search results" text="Render paginated program cards from `/api/programs/` or a similar backend endpoint." />
        <FeatureCard title="Filters" text="Country, major, tuition, deadline, and ranking filters should live in isolated UI state here." />
        <FeatureCard title="Detail views" text="Selected programs can expand into richer information panels or route-level detail pages." />
      </section>
    </>
  );
}
