import PageHero from "../components/PageHero";
import RecruiterApplicationDetailsSection from "../components/RecruiterApplicationDetailsSection";

/** Lists every supplemental application detail this recruiter has published; create/edit/delete here or from Programs. */
export default function RecruiterApplicationDetailsPage({ currentUser }) {
  const university = currentUser?.profile?.university_name || "";
  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="Application details"
        summary={
          university
            ? `All supplemental postings you have published for ${university}—PDFs, notes, and descriptions. Manage them here or under Programs.`
            : "All supplemental postings you have published—PDFs, notes, and descriptions. Manage them here or under Programs."
        }
      />
      <RecruiterApplicationDetailsSection />
    </>
  );
}
