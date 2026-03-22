import FeatureCard from "../components/FeatureCard";
import PageHero from "../components/PageHero";

export default function ShortlistPage() {
  return (
    <>
      <PageHero
        eyebrow="Shortlist"
        title="Recommendation and comparison workflow"
        summary="This page can host recommended programs, user-curated shortlist items, and comparison views driven by backend recommendation logic."
      />

      <section className="feature-grid">
        <FeatureCard title="AI recommendations" text="Add a recommendation panel once Django exposes ranking and explanation endpoints." />
        <FeatureCard title="Shortlist state" text="Keep shortlist state in feature-level hooks or a shared store if several routes need it." />
        <FeatureCard title="Comparison flow" text="The shortlist is the right place to launch side-by-side comparison of selected programs." />
      </section>
    </>
  );
}
