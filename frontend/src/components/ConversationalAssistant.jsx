function AssistantMetaList({ items, type, programLookup }) {
  if (!items?.length) {
    return null;
  }

  return (
    <div className="assistant-insight-list">
      {items.map((item, index) => {
        const programName = programLookup[item.program_id] || `Program #${item.program_id}`;
        return (
          <article key={`${type}-${item.program_id}-${index}`} className="assistant-insight-card">
            <div className="assistant-insight-meta">
              <strong>{programName}</strong>
              {type === "callouts" ? (
                <span className="status-chip" data-tone="upcoming">
                  {item.label}
                </span>
              ) : null}
            </div>
            <p>{type === "callouts" ? item.callout : item.reason}</p>
          </article>
        );
      })}
    </div>
  );
}

export default function ConversationalAssistant({
  title,
  subtitle,
  emptyTitle,
  emptyText,
  messages,
  question,
  onQuestionChange,
  onSubmit,
  onKeyDown,
  onPromptClick,
  loading,
  disabled,
  starterPrompts,
  followUpSuggestions,
  composerPlaceholder,
  loadingLabel = "Thinking...",
  submitLabel = "Ask assistant",
  helperText,
  programLookup = {},
}) {
  return (
    <div className="planner-assistant assistant-surface">
      <div className="planner-subheader assistant-subheader">
        <div>
          <h3>{title}</h3>
          <span className="planner-muted">{subtitle}</span>
        </div>
      </div>

      {starterPrompts?.length ? (
        <div className="assistant-chip-row" aria-label="Starter prompts">
          {starterPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="assistant-chip"
              onClick={() => onPromptClick(prompt)}
              disabled={disabled || loading}
            >
              {prompt}
            </button>
          ))}
        </div>
      ) : null}

      <div className="planner-assistant-thread">
        {messages.length === 0 ? (
          <div className="planner-empty planner-empty-compact">
            <h3>{emptyTitle}</h3>
            <p>{emptyText}</p>
          </div>
        ) : (
          messages.map((message) => (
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
                <strong>{message.role === "user" ? "You" : "Atlas Assistant"}</strong>
              </div>
              <p>{message.text}</p>
              <AssistantMetaList items={message.programReasons} type="reasons" programLookup={programLookup} />
              <AssistantMetaList items={message.programCallouts} type="callouts" programLookup={programLookup} />
            </article>
          ))
        )}
        {loading ? (
          <article className="assistant-message assistant-message-assistant assistant-message-pending">
            <div className="assistant-message-meta">
              <strong>Atlas Assistant</strong>
              <span className="status-chip" data-tone="upcoming">
                {loadingLabel}
              </span>
            </div>
            <p>Reviewing the current program context and preparing a grounded answer.</p>
          </article>
        ) : null}
      </div>

      {followUpSuggestions?.length ? (
        <div className="assistant-chip-row" aria-label="Follow-up suggestions">
          {followUpSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="assistant-chip assistant-chip-followup"
              onClick={() => onPromptClick(suggestion)}
              disabled={disabled || loading}
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}

      <form className="planner-assistant-form" onSubmit={onSubmit}>
        <label className="plan-edit-block">
          Ask the assistant
          <textarea
            value={question}
            onChange={(event) => onQuestionChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={composerPlaceholder}
            disabled={disabled || loading}
          />
        </label>
        <div className="plan-item-footer">
          <span className="planner-muted">{helperText}</span>
          <button type="submit" className="button" disabled={disabled || loading || !question.trim()}>
            {loading ? loadingLabel : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
