import PageHero from "../components/PageHero";
import ProgramCard from "../components/ProgramCard";

export default function ShortlistPage({
  shortlistedPrograms,
  comparedIds,
  onToggleShortlist,
  onToggleCompare,
}) {
  return (
    <>
      <PageHero
        eyebrow="Shortlist"
        title="Saved programs ready for review and comparison"
        summary="Your shortlist is where the search narrows into real decisions. Keep promising programs here, then send the strongest options into compare."
        actions={[
          { label: "Back to discovery", href: "/discovery", variant: "button button-secondary" },
          { label: "Open compare board", href: "/compare", variant: "button" },
        ]}
      />

      <section className="shortlist-summary-grid">
        <article className="stat-card">
          <span>Shortlisted</span>
          <strong>{shortlistedPrograms.length}</strong>
        </article>
        <article className="stat-card">
          <span>Selected to compare</span>
          <strong>{shortlistedPrograms.filter((program) => comparedIds.includes(program.id)).length}</strong>
        </article>
        <article className="stat-card">
          <span>Recommended max compare set</span>
          <strong>4</strong>
        </article>
      </section>

      {shortlistedPrograms.length === 0 ? (
        <section className="empty-state">
          <h2>Your shortlist is empty</h2>
          <p>Add programs from Discovery to start tracking serious candidates.</p>
        </section>
      ) : (
        <section className="program-list">
          {shortlistedPrograms.map((program) => (
            <ProgramCard
              key={program.id}
              program={program}
              isShortlisted
              isCompared={comparedIds.includes(program.id)}
              onToggleShortlist={onToggleShortlist}
              onToggleCompare={onToggleCompare}
            />
          ))}
        </section>
      )}
    </>
  );
}
