import { useEffect, useMemo, useState } from "react";
import { askDiscoveryAssistant } from "../api/discoveryApi";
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

const starterPrompts = [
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

function summarizeUserProfile(currentUser) {
  if (!currentUser) return {};

  return {
    full_name: currentUser.full_name || "",
    role: currentUser.role || "",
    citizenship: currentUser.profile?.citizenship || "",
    current_education: currentUser.profile?.current_education || "",
    target_country: currentUser.profile?.target_country || "",
    target_degrees: currentUser.profile?.target_degrees || [],
  };
}

function summarizeProgram(program) {
  return {
    id: program.id,
    university: program.university,
    program: program.program,
    country: program.country,
    city: program.city,
    degreeLevel: program.degreeLevel,
    subject: program.subject,
    tuition: program.tuition,
    duration: program.duration,
    intake: program.intake,
    deadline: program.deadline,
    rankingBand: program.rankingBand,
    scholarship: program.scholarship,
    internship: program.internship,
    eligible: program.eligible,
    minGpa: program.minGpa,
    englishRequirement: program.englishRequirement,
    matchScore: program.matchScore,
    fitReasons: program.fitReasons,
    cautions: program.cautions,
  };
}

function formatProgramReasons(items, programNameById) {
  if (!Array.isArray(items) || items.length === 0) {
    return "";
  }

  return items
    .map((item) => `• ${programNameById[item.program_id] || item.title}: ${item.reason}`)
    .join("\n");
}

export default function DiscoveryPage({
  currentUser,
  programs,
  shortlistedIds,
  comparedIds,
  onToggleShortlist,
  onToggleCompare,
}) {
  const [filters, setFilters] = useState(defaultFilters);
  const [chatState, setChatState] = useState("idle");
  const [chatError, setChatError] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatDraft, setChatDraft] = useState("");
  const [followUpSuggestions, setFollowUpSuggestions] = useState(starterPrompts);

  const countries = useMemo(() => ["All", ...new Set(programs.map((program) => program.country))], [programs]);
  const subjects = useMemo(() => ["All", ...new Set(programs.map((program) => program.subject))], [programs]);
  const intakes = useMemo(() => ["All", ...new Set(programs.map((program) => program.intake))], [programs]);

  const filteredPrograms = useMemo(
    () =>
      sortPrograms(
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
      ),
    [filters, programs],
  );

  const recommendedPrograms = useMemo(() => filteredPrograms.slice(0, 3), [filteredPrograms]);
  const recommendationSignature = useMemo(
    () =>
      JSON.stringify({
        filters,
        recommendedProgramIds: recommendedPrograms.map((program) => program.id),
        userId: currentUser?.id || "anonymous",
      }),
    [currentUser?.id, filters, recommendedPrograms],
  );

  const programNameById = useMemo(
    () =>
      Object.fromEntries(
        recommendedPrograms.map((program) => [program.id, `${program.program} at ${program.university}`]),
      ),
    [recommendedPrograms],
  );

  useEffect(() => {
    setChatState("idle");
    setChatError("");
    setChatMessages([]);
    setChatDraft("");
    setFollowUpSuggestions(starterPrompts);
  }, [recommendationSignature]);

  const updateFilter = (key, value) => {
    setFilters((currentFilters) => ({
      ...currentFilters,
      [key]: value,
    }));
  };

  const resetFilters = () => {
    setFilters(defaultFilters);
  };

  const submitChat = async (rawQuestion) => {
    const question = rawQuestion.trim();
    if (!question || recommendedPrograms.length === 0) {
      return;
    }

    const userMessage = {
      id: `discovery-user-${Date.now()}`,
      role: "user",
      text: question,
    };

    const nextMessages = [...chatMessages, userMessage];
    setChatMessages(nextMessages);
    setChatDraft("");
    setChatState("loading");
    setChatError("");

    try {
      const response = await askDiscoveryAssistant({
        user_profile: summarizeUserProfile(currentUser),
        filters,
        programs: recommendedPrograms.map(summarizeProgram),
        question,
        history: nextMessages.map((message) => ({
          role: message.role,
          text: message.text,
        })),
      });

      const reasonAppendix = formatProgramReasons(response.program_reasons, programNameById);
      const assistantText = reasonAppendix ? `${response.reply}\n\n${reasonAppendix}` : response.reply;

      setChatMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `discovery-assistant-${Date.now()}`,
          role: "assistant",
          text: assistantText,
        },
      ]);
      setFollowUpSuggestions(response.follow_up_suggestions || starterPrompts);
      setChatState("success");
    } catch (error) {
      setChatMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `discovery-error-${Date.now()}`,
          role: "assistant",
          text: error.message,
          isError: true,
        },
      ]);
      setChatError(error.message);
      setChatState("error");
    }
  };

  const handleChatSubmit = async (event) => {
    event.preventDefault();
    await submitChat(chatDraft);
  };

  return (
    <>
      <PageHero
        eyebrow="Discovery"
        title="Program search, filtering, and AI-based shortlisting"
        summary="Start with hard constraints, refine with preferences, then shortlist and compare the strongest options. The AI picks section now supports chat-style follow-up questions about why these programs surfaced."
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

            <section className="ai-summary-panel">
              <div className="section-heading-inline">
                <div>
                  <p className="list-label">AI chat</p>
                  <h3>Ask why these picks showed up</h3>
                </div>
              </div>

              {recommendedPrograms.length === 0 ? (
                <p className="support-text">Adjust the filters to surface recommendations first.</p>
              ) : (
                <>
                  <div className="discovery-chat-suggestions">
                    {followUpSuggestions.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        className="discovery-suggestion-chip"
                        onClick={() => submitChat(prompt)}
                        disabled={chatState === "loading"}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>

                  <div className="planner-assistant">
                    <div className="planner-assistant-thread discovery-chat-thread">
                      {chatMessages.length === 0 ? (
                        <article className="assistant-message assistant-message-assistant">
                          <div className="assistant-message-meta">
                            <strong>Atlas Discovery AI</strong>
                          </div>
                          <p>
                            Ask about tradeoffs, budget fit, internships, deadlines, or why one recommendation ranked above another.
                          </p>
                        </article>
                      ) : (
                        chatMessages.map((message) => (
                          <article
                            key={message.id}
                            className={
                              message.role === "user"
                                ? "assistant-message assistant-message-user"
                                : message.isError
                                  ? "assistant-message assistant-message-error"
                                  : "assistant-message assistant-message-assistant"
                            }
                          >
                            <div className="assistant-message-meta">
                              <strong>{message.role === "user" ? "You" : "Atlas Discovery AI"}</strong>
                            </div>
                            <p>{message.text}</p>
                          </article>
                        ))
                      )}
                    </div>

                    <form className="planner-assistant-form" onSubmit={handleChatSubmit}>
                      <label className="field-block">
                        <span>Ask about the current AI picks</span>
                        <textarea
                          className="discovery-chat-input"
                          value={chatDraft}
                          onChange={(event) => setChatDraft(event.target.value)}
                          placeholder="Why is this better than the other two? Which one has the strongest scholarship and internship balance?"
                          disabled={chatState === "loading"}
                        />
                      </label>
                      {chatError ? <p className="summary-error">{chatError}</p> : null}
                      <button
                        type="submit"
                        className="button button-secondary"
                        disabled={chatState === "loading" || !chatDraft.trim()}
                      >
                        {chatState === "loading" ? "Thinking..." : "Send"}
                      </button>
                    </form>
                  </div>
                </>
              )}
            </section>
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
