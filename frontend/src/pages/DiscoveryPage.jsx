import { useEffect, useRef, useState } from "react";
import { getDiscoverySummary, rankDiscoveryPrograms } from "../api/discoveryAssistantApi";
import ConversationalAssistant from "../components/ConversationalAssistant";
import PageHero from "../components/PageHero";
import ProgramCard from "../components/ProgramCard";

const TUITION_FALLBACK = 200000;
const TUITION_STEP = 1000;
const TUITION_MIN = 5000;

const defaultFilters = {
  query: "",
  country: "All",
  subject: "All",
  intake: "All",
  tuitionMax: TUITION_FALLBACK,
  eligibleOnly: false,
  scholarshipOnly: false,
  internshipOnly: false,
  sortBy: "match",
};

function computeTuitionCeiling(programs) {
  const values = (programs || [])
    .map((program) => Number(program?.tuition) || 0)
    .filter((value) => value > 0);
  if (values.length === 0) {
    return TUITION_FALLBACK;
  }
  const rawMax = Math.max(...values);
  const ceiling = Math.ceil(rawMax / TUITION_STEP) * TUITION_STEP;
  return Math.max(ceiling, TUITION_MIN);
}

function buildDefaultFilters(currentUser, availableCountries = [], tuitionCeiling = TUITION_FALLBACK) {
  const targetCountry = currentUser?.profile?.target_country?.trim();
  const hasTargetCountry = targetCountry && availableCountries.includes(targetCountry);

  return {
    ...defaultFilters,
    country: hasTargetCountry ? targetCountry : "All",
    tuitionMax: tuitionCeiling,
  };
}

const DISCOVERY_STARTER_PROMPTS = [
  "Why were these picks recommended?",
  "Which one is best for my budget?",
  "Compare these picks for internship potential.",
];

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

function toHistoryPayload(messages) {
  return messages
    .filter((message) => !message.isError)
    .map((message) => ({
      role: message.role,
      text: message.text,
    }))
    .slice(-8);
}

export default function DiscoveryPage({
  currentUser,
  programs,
  shortlistedIds,
  comparedIds,
  onToggleShortlist,
  onToggleCompare,
}) {
  const countries = ["All", ...new Set(programs.map((program) => program.country))];
  const availableCountries = countries.filter((country) => country !== "All");
  const selectedTargetCountry = currentUser?.profile?.target_country?.trim() || "";
  const profileCountryAvailable = Boolean(selectedTargetCountry && availableCountries.includes(selectedTargetCountry));
  const tuitionCeiling = computeTuitionCeiling(programs);
  const [filters, setFilters] = useState(() => buildDefaultFilters(currentUser, availableCountries, tuitionCeiling));
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantState, setAssistantState] = useState("idle");
  const [followUpSuggestions, setFollowUpSuggestions] = useState([]);
  const [rankingState, setRankingState] = useState("idle");
  const [rankingError, setRankingError] = useState("");
  const [rankingSummary, setRankingSummary] = useState("");
  const [recommendedPrograms, setRecommendedPrograms] = useState([]);

  const subjects = ["All", ...new Set(programs.map((program) => program.subject))];
  const intakes = ["All", ...new Set(programs.map((program) => program.intake))];

  useEffect(() => {
    setFilters((currentFilters) => {
      const nextCountry = profileCountryAvailable ? selectedTargetCountry : "All";
      if (currentFilters.country === nextCountry) {
        return currentFilters;
      }
      return {
        ...currentFilters,
        country: nextCountry,
      };
    });
  }, [profileCountryAvailable, selectedTargetCountry]);

  useEffect(() => {
    setFilters((currentFilters) => {
      // When the catalog grows/shrinks, keep tuitionMax within the new range.
      // If the user was pinned to the old ceiling (i.e. "no budget cap"), ride
      // the ceiling up; otherwise only clamp down when it's above the new max.
      if (currentFilters.tuitionMax > tuitionCeiling || currentFilters.tuitionMax === defaultFilters.tuitionMax) {
        return { ...currentFilters, tuitionMax: tuitionCeiling };
      }
      return currentFilters;
    });
  }, [tuitionCeiling]);

  const filteredPrograms = sortPrograms(
    programs.filter((program) => {
      const query = filters.query.trim().toLowerCase();

      if (query && !`${program.university} ${program.program} ${program.subject}`.toLowerCase().includes(query)) {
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

  const filteredProgramSignature = filteredPrograms.map((program) => program.id).join(":");
  const recommendationSignature = recommendedPrograms.map((program) => program.id).join(":");
  const programLookup = Object.fromEntries(recommendedPrograms.map((program) => [program.id, program.program]));

  const rankCacheRef = useRef(new Map());
  const lastRankSignatureRef = useRef("");

  useEffect(() => {
    let cancelled = false;

    if (filteredPrograms.length === 0) {
      setRecommendedPrograms([]);
      setRankingSummary("");
      setRankingError("");
      setRankingState("idle");
      return undefined;
    }

    const candidateIds = filteredPrograms.slice(0, 12).map((p) => p.id);
    const signature = [
      filters.sortBy || "",
      filters.country || "",
      filters.degree || "",
      filters.intake || "",
      filters.budgetCap || "",
      filters.eligibleOnly ? "1" : "0",
      candidateIds.join(","),
    ].join("|");

    if (lastRankSignatureRef.current === signature && rankCacheRef.current.has(signature)) {
      return undefined;
    }

    const cached = rankCacheRef.current.get(signature);
    if (cached) {
      lastRankSignatureRef.current = signature;
      setRecommendedPrograms(cached.recommendedPrograms);
      setRankingSummary(cached.summary);
      setRankingState("ready");
      setRankingError("");
      return undefined;
    }

    const debounceMs = 500;
    const timer = setTimeout(async () => {
      setRankingState("loading");
      setRankingError("");

      const candidatePrograms = filteredPrograms.slice(0, 12);
      const programMap = new Map(filteredPrograms.map((p) => [p.id, p]));

      async function callOnce() {
        return rankDiscoveryPrograms({
          user_profile: currentUser,
          filters,
          programs: candidatePrograms,
        });
      }

      let data;
      try {
        data = await callOnce();
      } catch (firstError) {
        if (cancelled) return;
        const msg = String(firstError?.message || "");
        const transient = /503|busy|UNAVAILABLE|RESOURCE_EXHAUSTED|rate limit/i.test(msg);
        if (transient) {
          await new Promise((r) => setTimeout(r, 700));
          try {
            data = await callOnce();
          } catch (retryError) {
            if (cancelled) return;
            setRankingError(retryError.message || msg);
            setRankingState("error");
            return;
          }
        } else {
          setRankingError(msg);
          setRankingState("error");
          return;
        }
      }

      if (cancelled) return;
      const rankedPrograms = (data.ranked_programs || [])
        .map((item) => {
          const program = programMap.get(item.program_id);
          if (!program) return null;
          return {
            ...program,
            matchScore: item.match_score,
            fitReasons: [item.reason, ...(program.fitReasons || [])].filter(Boolean).slice(0, 3),
            cautions: item.cautions || [],
          };
        })
        .filter(Boolean);
      const topPicks = rankedPrograms.slice(0, 3);

      rankCacheRef.current.set(signature, { recommendedPrograms: topPicks, summary: data.summary || "" });
      if (rankCacheRef.current.size > 30) {
        const firstKey = rankCacheRef.current.keys().next().value;
        rankCacheRef.current.delete(firstKey);
      }
      lastRankSignatureRef.current = signature;

      setRecommendedPrograms(topPicks);
      setRankingSummary(data.summary || "");
      setRankingState("ready");
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentUser, filters, filteredProgramSignature]);

  useEffect(() => {
    setAssistantMessages([]);
    setAssistantQuestion("");
    setAssistantState("idle");
    setFollowUpSuggestions([]);
  }, [recommendationSignature]);

  function updateFilter(key, value) {
    setFilters((currentFilters) => ({
      ...currentFilters,
      [key]: value,
    }));
  }

  function resetFilters() {
    setFilters(buildDefaultFilters(currentUser, availableCountries, tuitionCeiling));
  }

  async function submitQuestion(questionText) {
    const trimmedQuestion = questionText.trim();
    if (!trimmedQuestion || recommendedPrograms.length === 0 || assistantState === "loading") {
      return;
    }

    const nextUserMessage = {
      id: `discovery-user-${Date.now()}`,
      role: "user",
      text: trimmedQuestion,
    };
    const history = [...assistantMessages, nextUserMessage];

    setAssistantMessages(history);
    setAssistantQuestion("");
    setAssistantState("loading");

    try {
      const data = await getDiscoverySummary({
        user_profile: currentUser,
        filters,
        programs: recommendedPrograms,
        question: trimmedQuestion,
        history: toHistoryPayload(history),
      });

      setAssistantMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `discovery-assistant-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          programReasons: data.program_reasons || [],
        },
      ]);
      setFollowUpSuggestions(data.follow_up_suggestions || []);
      setAssistantState("ready");
    } catch (error) {
      setAssistantMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `discovery-error-${Date.now()}`,
          role: "assistant",
          text: error.message,
          isError: true,
        },
      ]);
      setFollowUpSuggestions([]);
      setAssistantState("error");
    }
  }

  function handleAssistantSubmit(event) {
    event.preventDefault();
    submitQuestion(assistantQuestion);
  }

  function handleAssistantKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }
    event.preventDefault();
    submitQuestion(assistantQuestion);
  }

  return (
    <>
      <PageHero
        eyebrow="Discovery"
        title="Program search, filtering, and AI-based shortlisting"
        summary="Start with hard constraints, refine with preferences, then shortlist and compare the strongest options. Match scores combine your profile with the program catalog."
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
                min={TUITION_MIN}
                max={tuitionCeiling}
                step={TUITION_STEP}
                value={Math.min(filters.tuitionMax, tuitionCeiling)}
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
              {selectedTargetCountry ? (
                <p className="support-text">
                  Profile target country: {selectedTargetCountry}
                  {!profileCountryAvailable ? " (no current matches, showing all countries)" : ""}
                </p>
              ) : null}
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
                {rankingSummary ? <p className="support-text">{rankingSummary}</p> : null}
              </div>
              <span className="support-text">
                {rankingState === "loading"
                  ? "Refreshing picks..."
                  : rankingState === "error"
                    ? "AI picks unavailable — showing filtered results below."
                    : `Top ${recommendedPrograms.length} ranked results`}
              </span>
            </div>

            {rankingState === "loading" ? <section className="planner-banner">Generating ranked picks...</section> : null}

            {recommendedPrograms.length > 0 ? (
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
            ) : rankingState === "idle" ? (
              <section className="empty-state empty-state-compact">
                <h2>No programs match these filters</h2>
                <p>Widen the filters to see ranked picks.</p>
              </section>
            ) : null}

            <ConversationalAssistant
              title="AI picks assistant"
              subtitle="Ask why these programs surfaced, what tradeoffs matter, and which choice best matches your current constraints."
              emptyTitle={recommendedPrograms.length === 0 ? "No AI picks yet" : "Ask about the current picks"}
              emptyText={
                recommendedPrograms.length === 0
                  ? "Adjust the filters until at least one program appears in AI picks, then ask the assistant to explain the shortlist."
                  : "The assistant answers against your current profile, active filters, and the specific picks shown above."
              }
              messages={assistantMessages}
              question={assistantQuestion}
              onQuestionChange={setAssistantQuestion}
              onSubmit={handleAssistantSubmit}
              onKeyDown={handleAssistantKeyDown}
              onPromptClick={submitQuestion}
              loading={assistantState === "loading"}
              disabled={recommendedPrograms.length === 0 || rankingState === "loading"}
              starterPrompts={DISCOVERY_STARTER_PROMPTS}
              followUpSuggestions={followUpSuggestions}
              composerPlaceholder="Ask why these picks surfaced, which one best fits your budget, or what tradeoff matters most."
              helperText="Uses your profile, current filters, and the picks shown above."
              programLookup={programLookup}
            />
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
