import PageHero from "../components/PageHero";

export default function PlaceholderWorkspacePage({ eyebrow, title, summary, highlights }) {
  return (
    <>
      <PageHero eyebrow={eyebrow} title={title} summary={summary} />

      <section className="placeholder-stack">
        <section className="planner-panel">
          <h2>Planned tabs in this workspace</h2>
          <div className="placeholder-list">
            {highlights.map((item) => (
              <article key={item.title} className="requirement-row placeholder-row">
                <strong>{item.title}</strong>
                <span>{item.text}</span>
              </article>
            ))}
          </div>
        </section>

        <section className="empty-state">
          <h2>Placeholder only</h2>
          <p>This role-specific area exists so navigation and landing pages are now in the right place. Functional tools can be added tab by tab later.</p>
        </section>
      </section>
    </>
  );
}
