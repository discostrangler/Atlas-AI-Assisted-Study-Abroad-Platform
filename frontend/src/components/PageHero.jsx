export default function PageHero({ eyebrow, title, summary, actions }) {
  return (
    <section className="page-hero">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-summary">{summary}</p>
      </div>

      {actions?.length ? (
        <div className="hero-actions">
          {actions.map((action) => (
            <a key={action.label} className={action.variant || "button"} href={action.href}>
              {action.label}
            </a>
          ))}
        </div>
      ) : null}
    </section>
  );
}
