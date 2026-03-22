import FeatureCard from "../components/FeatureCard";
import PageHero from "../components/PageHero";

export default function ProfilePage() {
  return (
    <>
      <PageHero
        eyebrow="Profile"
        title="Student and recruiter identity workspace"
        summary="This page is reserved for onboarding, user preferences, role-specific settings, and access-controlled profile data from Django."
      />

      <section className="feature-grid">
        <FeatureCard title="Student preferences" text="Academic background, destination goals, budget, and intake preferences belong here." />
        <FeatureCard title="Recruiter context" text="Institution details and managed program ownership can be surfaced for recruiter users." />
        <FeatureCard title="Auth integration" text="Connect this page to Django authentication and protected profile APIs when the backend is ready." />
      </section>
    </>
  );
}
