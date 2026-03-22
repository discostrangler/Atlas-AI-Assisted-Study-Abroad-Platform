import { useState } from "react";
import PageHero from "../components/PageHero";
import ProgramCard from "../components/ProgramCard";

const defaultFilters = {
  query: "",
  country: "All",
  subject: "All",
  intake: "All",
  tuitionMax: 40000,
  eligibleOnly: false,
  scholarshipOnly: false,
  internshipOnly: false,
  sortBy: "match",
};

function sortPrograms(programs, sortBy) {
  const sorted = [...programs];

  if (sortBy === "tuition") {
    sorted.sort((left, right) => left.tuition - right.tuition);
  } else if (sortBy === "deadline") {
    sorted.sort((left, right) => left.deadline.localeCompare(right.deadline));
  } else {
    sorted.sort((left, right) => right.matchScore - left.matchScore);
  }

  return sorted;
}

export default function DiscoveryPage({
  programs,
  shortlistedIds,
  comparedIds,
  onToggleShortlist,
  onToggleCompare,
}) {
  const [filters, setFilters] = useState(defaultFilters);

  const countries = ["All", ...new Set(programs.map((program) => program.country))];
  const subjects = ["All", ...new Set(programs.map((program) => program.subject))];
  const intakes = ["All", ...new Set(programs.map((program) => program.intake))];

  const filteredPrograms = sortPrograms(
    programs.filter((program) => {
      const query = filters.query.trim().toLowerCase();

      if (
        query &&
        !`${program.university} ${program.program} ${program.subject}`.toLowerCase().includes(query)
      ) {
        return false;
      }

      if (filters.country !== "All" && program.country !== filters.country) {
        return false;
      }

      if (filters.subject !== "All" && program.subject !== filters.subject) {
        return false;
      }

      if (filters.intake !== "All" && program.intake !== filters.intake) {
        return false;
      }

      if (program.tuition > filters.tuitionMax) {
        return false;
      }

      if (filters.eligibleOnly && !program.eligible) {
        return false;
      }

      if (filters.scholarshipOnly && !program.scholarship) {
        return false;
      }

      if (filters.internshipOnly && !program.internship) {
        return false;
      }

      return true;
    }),
    filters.sortBy,
  );

  const recommendedPrograms = filteredPrograms.slice(0, 3);

  const updateFilter = (key, value) => {
    setFilters((currentFilters) => ({
      ...currentFilters,
      [key]: value,
    }));
  };

  const resetFilters = () => {
    setFilters(defaultFilters);
  };

  return (
    <>
      <PageHero
        eyebrow="Discovery"
        title="Program search, filtering, and AI-based shortlisting"
        summary="Start with hard constraints, refine with preferences, then shortlist and compare the strongest options. This first version uses local mock data and client-side filtering."
        actions={[
          { label: "Open shortlist", href: "/shortlist", variant: "button" },
          { label: "Compare selected", href: "/compare", variant: "button button-secondary" },
        ]}
      />

      <section className="program-shell">
        <aside className="filter-panel">
          <div className="section-heading-inline">
            <h2>Filters</h2>
            <button type="button" className="text-button" onClick={resetFilters}>
              Clear all
            </button>
          </div>

          <label className="field-block">
            <span>Search</span>
            <input
              className="text-input"
              type="text"
              value={filters.query}
              onChange={(event) => updateFilter("query", event.target.value)}
              placeholder="Program, university, subject"
            />
          </label>

          <label className="field-block">
            <span>Country</span>
            <div className="select-shell">
              <select className="select-input" value={filters.country} onChange={(event) => updateFilter("country", event.target.value)}>
              {countries.map((country) => (
                  <option key={country} value={country}>
                  {country}
                  </option>
              ))}
              </select>
            </div>
          </label>

          <label className="field-block">
            <span>Subject</span>
            <div className="select-shell">
              <select className="select-input" value={filters.subject} onChange={(event) => updateFilter("subject", event.target.value)}>
              {subjects.map((subject) => (
                  <option key={subject} value={subject}>
                  {subject}
                  </option>
              ))}
              </select>
            </div>
          </label>

          <label className="field-block">
            <span>Intake</span>
            <div className="select-shell">
              <select className="select-input" value={filters.intake} onChange={(event) => updateFilter("intake", event.target.value)}>
              {intakes.map((intake) => (
                  <option key={intake} value={intake}>
                  {intake}
                  </option>
              ))}
              </select>
            </div>
          </label>

          <label className="field-block">
            <span>Budget ceiling</span>
            <div className="range-shell">
              <div className="range-topline">
                <strong>${filters.tuitionMax.toLocaleString()}</strong>
                <small>Maximum tuition</small>
              </div>
              <input
                className="range-input"
                type="range"
                min="5000"
                max="40000"
                step="1000"
                value={filters.tuitionMax}
                onChange={(event) => updateFilter("tuitionMax", Number(event.target.value))}
              />
            </div>
          </label>

          <div className="field-block">
            <span>Constraint toggles</span>
            <div className="native-toggle-list">
              <label className="native-toggle">
                <input
                  type="checkbox"
                  checked={filters.eligibleOnly}
                  onChange={(event) => updateFilter("eligibleOnly", event.target.checked)}
                />
                <span className="native-toggle-box" />
                <span className="native-toggle-copy">
                  <strong>Eligible now</strong>
                  <small>Hide programs that need profile improvement.</small>
                </span>
              </label>

              <label className="native-toggle">
                <input
                  type="checkbox"
                  checked={filters.scholarshipOnly}
                  onChange={(event) => updateFilter("scholarshipOnly", event.target.checked)}
                />
                <span className="native-toggle-box" />
                <span className="native-toggle-copy">
                  <strong>Scholarships only</strong>
                  <small>Prioritize programs with funding support.</small>
                </span>
              </label>

              <label className="native-toggle">
                <input
                  type="checkbox"
                  checked={filters.internshipOnly}
                  onChange={(event) => updateFilter("internshipOnly", event.target.checked)}
                />
                <span className="native-toggle-box" />
                <span className="native-toggle-copy">
                  <strong>Internship path</strong>
                  <small>Show programs with internship opportunities.</small>
                </span>
              </label>
            </div>
          </div>
        </aside>

        <div className="program-results">
          <section className="results-toolbar">
            <div>
              <p className="list-label">Program results</p>
              <h2>{filteredPrograms.length} matching programs</h2>
            </div>

            <label className="field-inline">
              <span>Sort by</span>
              <div className="select-shell select-shell-compact">
                <select className="select-input" value={filters.sortBy} onChange={(event) => updateFilter("sortBy", event.target.value)}>
                  <option value="match">Best match</option>
                  <option value="tuition">Lowest tuition</option>
                  <option value="deadline">Earliest deadline</option>
                </select>
              </div>
            </label>
          </section>

          <section className="recommendation-panel">
            <div className="section-heading-inline">
              <div>
                <p className="list-label">AI picks</p>
                <h2>Recommended for your current filters</h2>
              </div>
              <span className="support-text">Top {recommendedPrograms.length} ranked results</span>
            </div>

            <div className="program-rail">
              {recommendedPrograms.map((program) => (
                <ProgramCard
                  key={program.id}
                  className="program-card-rail"
                  program={program}
                  isShortlisted={shortlistedIds.includes(program.id)}
                  isCompared={comparedIds.includes(program.id)}
                  onToggleShortlist={onToggleShortlist}
                  onToggleCompare={onToggleCompare}
                />
              ))}
            </div>
          </section>

          <section className="program-list">
            {filteredPrograms.map((program) => (
              <ProgramCard
                key={program.id}
                program={program}
                isShortlisted={shortlistedIds.includes(program.id)}
                isCompared={comparedIds.includes(program.id)}
                onToggleShortlist={onToggleShortlist}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </section>
        </div>
      </section>
    </>
  );
}
