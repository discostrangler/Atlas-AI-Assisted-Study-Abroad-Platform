import { useEffect, useState } from "react";
import { askCompareAssistant } from "../api/compareAssistantApi";
import ConversationalAssistant from "../components/ConversationalAssistant";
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

const COMPARE_STARTER_PROMPTS = [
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

function toHistoryPayload(messages) {
  return messages
    .filter((message) => !message.isError)
    .map((message) => ({
      role: message.role,
      text: message.text,
    }))
    .slice(-8);
}

export default function ComparePage({ currentUser, comparedPrograms }) {
  const programs = normalizePrograms(comparedPrograms);
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantState, setAssistantState] = useState("idle");
  const [followUpSuggestions, setFollowUpSuggestions] = useState([]);

  const comparisonSignature = programs.map((program) => program.id).join(":");
  const programLookup = Object.fromEntries(programs.map((program) => [program.id, program.program]));

  useEffect(() => {
    setAssistantMessages([]);
    setAssistantQuestion("");
    setAssistantState("idle");
    setFollowUpSuggestions([]);
  }, [comparisonSignature]);

  async function submitQuestion(questionText) {
    const trimmedQuestion = questionText.trim();
    if (!trimmedQuestion || programs.length === 0 || assistantState === "loading") {
      return;
    }

    const nextUserMessage = {
      id: `compare-user-${Date.now()}`,
      role: "user",
      text: trimmedQuestion,
    };
    const history = [...assistantMessages, nextUserMessage];

    setAssistantMessages(history);
    setAssistantQuestion("");
    setAssistantState("loading");

    try {
      const data = await askCompareAssistant({
        user_profile: currentUser,
        programs,
        question: trimmedQuestion,
        history: toHistoryPayload(history),
      });

      setAssistantMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `compare-assistant-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          programCallouts: data.program_callouts || [],
        },
      ]);
      setFollowUpSuggestions(data.follow_up_suggestions || []);
      setAssistantState("ready");
    } catch (error) {
      setAssistantMessages((currentMessages) => [
        ...currentMessages,
        {
          id: `compare-error-${Date.now()}`,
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
        <section className="compare-assistant-layout">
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

          <section className="compare-table-shell compare-assistant-shell">
            <ConversationalAssistant
              title="Compare assistant"
              subtitle="Ask for a recommendation, budget-safe view, or a sharper read on the biggest tradeoffs across these selections."
              emptyTitle="Ask about the compared programs"
              emptyText="The assistant reasons only over your current profile, the compared programs on this page, and the recent compare chat."
              messages={assistantMessages}
              question={assistantQuestion}
              onQuestionChange={setAssistantQuestion}
              onSubmit={handleAssistantSubmit}
              onKeyDown={handleAssistantKeyDown}
              onPromptClick={submitQuestion}
              loading={assistantState === "loading"}
              disabled={programs.length === 0}
              starterPrompts={COMPARE_STARTER_PROMPTS}
              followUpSuggestions={followUpSuggestions}
              composerPlaceholder="Ask which program looks strongest overall, what the budget-safe option is, or which tradeoff matters most."
              helperText="The assistant compares tuition, living cost, deadlines, duration, scholarships, internships, eligibility, and overall fit using only the programs shown here."
              programLookup={programLookup}
            />
          </section>
        </section>
      )}
    </>
  );
}
