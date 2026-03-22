const countryFlags = {
  Australia: "AU",
  Canada: "CA",
  Germany: "DE",
  Ireland: "IE",
  Netherlands: "NL",
  Singapore: "SG",
  "United Kingdom": "GB",
  "United States": "US",
};

function getFlagEmoji(country) {
  const countryCode = countryFlags[country];

  if (!countryCode) {
    return "";
  }

  return countryCode
    .toUpperCase()
    .split("")
    .map((char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
    .join("");
}

export default function ProgramCard({
  program,
  isShortlisted,
  isCompared,
  onToggleShortlist,
  onToggleCompare,
  className = "",
}) {
  return (
    <article className={`program-card ${className}`.trim()}>
      <div className="program-card-header">
        <div>
          <div className="program-location-row">
            <span className="country-flag country-flag-inline" aria-hidden="true">
              {getFlagEmoji(program.country)}
            </span>
            <p className="program-eyebrow">
            {program.country} · {program.city}
            </p>
          </div>
          <h2>{program.program}</h2>
          <p className="program-university">{program.university}</p>
        </div>
        <div className="match-badge">
          <strong>{program.matchScore}%</strong>
          <span>match</span>
        </div>
      </div>

      <div className="program-meta-grid">
        <div>
          <span>Degree</span>
          <strong>{program.degreeLevel}</strong>
        </div>
        <div>
          <span>Subject</span>
          <strong>{program.subject}</strong>
        </div>
        <div>
          <span>Tuition</span>
          <strong>${program.tuition.toLocaleString()}</strong>
        </div>
        <div>
          <span>Deadline</span>
          <strong>{program.deadline}</strong>
        </div>
      </div>

      <div className="reason-group">
        <p className="list-label">Why this fits</p>
        <ul className="reason-list">
          {program.fitReasons.slice(0, 2).map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </div>

      <div className="program-flags">
        <span className={program.eligible ? "flag-pill" : "flag-pill flag-pill-muted"}>
          {program.eligible ? "Eligible now" : "Needs profile improvement"}
        </span>
        {program.scholarship ? <span className="flag-pill">Scholarships</span> : null}
        {program.internship ? <span className="flag-pill">Internship</span> : null}
      </div>

      <div className="program-actions">
        <button type="button" className={isShortlisted ? "button" : "button button-secondary"} onClick={() => onToggleShortlist(program.id)}>
          {isShortlisted ? "Shortlisted" : "Add to shortlist"}
        </button>
        <button type="button" className={isCompared ? "button" : "button button-secondary"} onClick={() => onToggleCompare(program.id)}>
          {isCompared ? "Selected to compare" : "Compare"}
        </button>
      </div>
    </article>
  );
}
