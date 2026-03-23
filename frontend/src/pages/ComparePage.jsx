import PageHero from "../components/PageHero";

const compareRows = [
  ["University", "university"],
  ["Program", "program"],
  ["Location", "location"],
  ["Degree", "degreeLevel"],
  ["Tuition", "tuitionLabel"],
  ["Living cost", "livingCostLabel"],
  ["Duration", "duration"],
  ["Intake", "intake"],
  ["Deadline", "deadline"],
  ["Ranking band", "rankingBand"],
  ["Scholarship", "scholarshipLabel"],
  ["Internship", "internshipLabel"],
  ["Min GPA", "minGpa"],
  ["English", "englishRequirement"],
  ["Eligibility", "eligibilityLabel"],
];

function normalizePrograms(programs) {
  return programs.map((program) => ({
    ...program,
    location: `${program.city}, ${program.country}`,
    tuitionLabel: `$${program.tuition.toLocaleString()}`,
    livingCostLabel: `$${program.livingCost.toLocaleString()}`,
    scholarshipLabel: program.scholarship ? "Available" : "Limited",
    internshipLabel: program.internship ? "Yes" : "No",
    eligibilityLabel: program.eligible ? "Eligible now" : "Needs improvement",
  }));
}

export default function ComparePage({ comparedPrograms }) {
  const programs = normalizePrograms(comparedPrograms);

  return (
    <>
      <PageHero
        eyebrow="Compare"
        title="Evaluate shortlisted programs side by side"
        summary="Use this view to compare the most important tradeoffs before you decide which programs deserve application effort."
      />

      {programs.length === 0 ? (
        <section className="empty-state">
          <h2>No programs selected for comparison</h2>
          <p>Select up to four programs from Discovery or Shortlist to populate this comparison board.</p>
        </section>
      ) : (
        <section className="compare-table-shell">
          <div className="compare-table-scroll">
            <table className="compare-table">
              <thead>
                <tr>
                  <th>Criteria</th>
                  {programs.map((program) => (
                    <th key={program.id}>
                      <span>{program.program}</span>
                      <small>{program.university}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compareRows.map(([label, key]) => (
                  <tr key={key}>
                    <td>{label}</td>
                    {programs.map((program) => (
                      <td key={`${program.id}-${key}`}>{program[key]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
