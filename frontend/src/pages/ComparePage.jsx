import { useEffect, useMemo, useState } from "react";
import { askCompareAssistant } from "../api/compareApi";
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

const compareStarterPrompts = [
  "Which program looks strongest overall?",
  "Which option is safest for my budget?",
  "Compare these for internship upside.",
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
    livingCost: program.livingCost,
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

function formatProgramCallouts(items, programNameById) {
  if (!Array.isArray(items) || items.length === 0) {
    return "";
  }

  return items
    .map((item) => `• ${programNameById[item.program_id] || item.title}: ${item.takeaway}`)
    .join("\n");
}

export default function ComparePage({ currentUser, comparedPrograms }) {
  const programs = useMemo(() => normalizePrograms(comparedPrograms), [comparedPrograms]);
  const [chatState, setChatState] = useState("idle");
  const [chatError, setChatError] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatDraft, setChatDraft] = useState("");
  const [followUpSuggestions, setFollowUpSuggestions] = useState(compareStarterPrompts);

  const compareSignature = useMemo(
    () => JSON.stringify(programs.map((program) => program.id)),
    [programs],
  );

  const programNameById = useMemo(
    () =>
      Object.fromEntries(
        programs.map((program) => [program.id, `${program.program} at ${program.university}`]),
      ),
    [programs],
  );

  useEffect(() => {
    setChatState("idle");
    setChatError("");
    setChatMessages([]);
    setChatDraft("");
    setFollowUpSuggestions(compareStarterPrompts);
  }, [compareSignature]);

  const submitChat = async (rawQuestion) => {
    const question = rawQuestion.trim();
    if (!question || programs.length < 2) {
      return;
    }

    const userMessage = {
      id: `compare-user-${Date.now()}`,
      role: "user",
      text: question,
    };

    const nextMessages = [...chatMessages, userMessage];
    setChatMessages(nextMessages);
    setChatDraft("");
    setChatState("loading");
    setChatError("");

    try {
      const response = await askCompareAssistant({
        user_profile: summarizeUserProfile(currentUser),
        programs: programs.map(summarizeProgram),
        question,
        history: nextMessages.map((message) => ({
          role: message.role,
          text: message.text,
        })),
      });

      const calloutAppendix = formatProgramCallouts(response.program_callouts, programNameById);
      const assistantText = calloutAppendix ? `${response.reply}\n\n${calloutAppendix}` : response.reply;

      setChatMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `compare-assistant-${Date.now()}`,
          role: "assistant",
          text: assistantText,
        },
      ]);
      setFollowUpSuggestions(response.follow_up_suggestions || compareStarterPrompts);
      setChatState("success");
    } catch (error) {
      setChatMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `compare-error-${Date.now()}`,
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
        eyebrow="Compare"
        title="Evaluate shortlisted programs side by side"
        summary="Use this view to compare the most important tradeoffs before you decide which programs deserve application effort. The compare assistant can now answer follow-up questions conversationally."
      />

      {programs.length === 0 ? (
        <section className="empty-state">
          <h2>No programs selected for comparison</h2>
          <p>Select up to four programs from Discovery or Shortlist to populate this comparison board.</p>
        </section>
      ) : (
        <>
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

          {programs.length >= 2 ? (
            <section className="compare-table-shell" style={{ marginTop: "1.25rem" }}>
              <div className="section-heading-inline">
                <div>
                  <p className="list-label">Compare chat</p>
                  <h2>Ask about the tradeoffs</h2>
                </div>
              </div>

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

              <div className="planner-assistant" style={{ marginTop: "1rem" }}>
                <div className="planner-assistant-thread discovery-chat-thread">
                  {chatMessages.length === 0 ? (
                    <article className="assistant-message assistant-message-assistant">
                      <div className="assistant-message-meta">
                        <strong>Atlas Compare AI</strong>
                      </div>
                      <p>
                        Ask which option looks strongest overall, safest financially, best for internships, or most realistic for your current profile.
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
                          <strong>{message.role === "user" ? "You" : "Atlas Compare AI"}</strong>
                        </div>
                        <p>{message.text}</p>
                      </article>
                    ))
                  )}
                </div>

                <form className="planner-assistant-form" onSubmit={handleChatSubmit}>
                  <label className="field-block">
                    <span>Ask about the current compare set</span>
                    <textarea
                      className="discovery-chat-input"
                      value={chatDraft}
                      onChange={(event) => setChatDraft(event.target.value)}
                      placeholder="Which of these is the best overall tradeoff? If I care about ROI and deadlines, what should I prioritize?"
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
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
