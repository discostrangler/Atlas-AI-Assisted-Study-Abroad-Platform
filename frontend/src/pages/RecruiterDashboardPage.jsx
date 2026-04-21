import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import { fetchRecruiterDashboardSummary } from "../api/recruiterApi";

function ActivityIcon({ type }) {
  const cls = `rdb-activity-icon rdb-activity-icon--${type}`;
  const label =
    type === "lor"
      ? "LOR"
      : type === "deadline"
        ? "Due"
        : type === "review"
          ? "Review"
          : "Apps";
  return <span className={cls} aria-hidden="true">{label}</span>;
}

const EMPTY_SUMMARY = {
  stats: [],
  tasks: [],
  activity: [],
  deadlines: [],
  notifications: [],
};

export default function RecruiterDashboardPage({ currentUser }) {
  const school = currentUser?.profile?.university_name || "Your institution";

  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [state, setState] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setError("");
    fetchRecruiterDashboardSummary()
      .then((data) => {
        if (cancelled) return;
        setSummary({
          stats: Array.isArray(data?.stats) ? data.stats : [],
          tasks: Array.isArray(data?.tasks) ? data.tasks : [],
          activity: Array.isArray(data?.activity) ? data.activity : [],
          deadlines: Array.isArray(data?.deadlines) ? data.deadlines : [],
          notifications: Array.isArray(data?.notifications) ? data.notifications : [],
        });
        setState("ready");
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e?.message || String(e));
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const { stats, tasks, activity, deadlines, notifications } = summary;
  const loading = state === "loading";

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="Dashboard"
        summary={`Overview for ${school}: metrics, tasks, recent activity, upcoming deadlines, and notifications. Data is loaded live from Supabase.`}
      />

      <div className="rdb-quicklinks" aria-label="Quick navigation">
        <Link to="/listings" className="rdb-quicklink">
          My listings
        </Link>
        <Link to="/programs/new" className="rdb-quicklink">
          Listing editor
        </Link>
        <Link to="/inbox" className="rdb-quicklink">
          Applications inbox
        </Link>
        <Link to="/settings" className="rdb-quicklink">
          Settings
        </Link>
      </div>

      {state === "error" ? (
        <p className="rdb-error" role="alert">
          Failed to load dashboard: {error}
        </p>
      ) : null}

      <div className="rdb-grid">
        {loading && stats.length === 0 ? (
          <p className="rdb-loading">Loading metrics…</p>
        ) : stats.length === 0 ? (
          <p className="rdb-empty">
            No metrics yet. Create a listing to start receiving applications.
          </p>
        ) : (
          stats.map((s) => (
            <article key={s.id} className="rdb-stat-card">
              <p className="rdb-stat-label">{s.label}</p>
              <p className="rdb-stat-value">{s.value}</p>
              <p className="rdb-stat-hint">{s.hint}</p>
            </article>
          ))
        )}
      </div>

      <div className="rdb-layout">
        <div className="rdb-layout-main">
          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Task queue</h2>
              <p className="rdb-panel-sub">What needs action soon</p>
            </div>
            {tasks.length === 0 ? (
              <p className="rdb-empty">
                {loading ? "Loading tasks…" : "No outstanding tasks."}
              </p>
            ) : (
              <ul className="rdb-task-list">
                {tasks.map((t) => (
                  <li
                    key={t.id}
                    className={`rdb-task-row ${t.urgent ? "rdb-task-row--urgent" : ""}`}
                  >
                    <div>
                      <p className="rdb-task-title">{t.title}</p>
                      <p className="rdb-task-meta">{t.meta}</p>
                      <p className="rdb-task-due">{t.due}</p>
                    </div>
                    <Link to="/inbox" className="button button-secondary">
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Activity feed</h2>
              <p className="rdb-panel-sub">Recent changes across programs and reviews</p>
            </div>
            {activity.length === 0 ? (
              <p className="rdb-empty">
                {loading ? "Loading activity…" : "No activity in the last window."}
              </p>
            ) : (
              <ul className="rdb-activity-list">
                {activity.map((a) => (
                  <li key={a.id} className="rdb-activity-row">
                    <ActivityIcon type={a.type} />
                    <div className="rdb-activity-body">
                      <p className="rdb-activity-text">{a.text}</p>
                      <p className="rdb-activity-time">{a.time}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="rdb-layout-aside" aria-label="Deadlines and notifications">
          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Key deadlines</h2>
              <p className="rdb-panel-sub">Next milestones on the calendar</p>
            </div>
            {deadlines.length === 0 ? (
              <p className="rdb-empty">
                {loading ? "Loading deadlines…" : "No upcoming deadlines found."}
              </p>
            ) : (
              <ol className="rdb-deadline-list">
                {deadlines.map((d) => (
                  <li key={d.id} className="rdb-deadline-item">
                    <div className="rdb-deadline-date">
                      <span className="rdb-deadline-day">{d.dateLabel}</span>
                      {d.daysUntil <= 14 ? (
                        <span className="rdb-deadline-badge">{d.daysUntil}d</span>
                      ) : (
                        <span className="rdb-deadline-soon">{d.daysUntil} days</span>
                      )}
                    </div>
                    <p className="rdb-deadline-title">{d.title}</p>
                  </li>
                ))}
              </ol>
            )}
            <p className="rdb-panel-foot">
              <Link to="/listings">View all listings</Link>
            </p>
          </section>

          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Notifications</h2>
              <p className="rdb-panel-sub">LOR status, system messages, committee notes</p>
            </div>
            {notifications.length === 0 ? (
              <p className="rdb-empty">
                {loading ? "Loading notifications…" : "No notifications."}
              </p>
            ) : (
              <ul className="rdb-notif-list">
                {notifications.map((n) => (
                  <li
                    key={n.id}
                    className={`rdb-notif-item ${n.unread ? "rdb-notif-item--unread" : ""}`}
                  >
                    <p className="rdb-notif-title">{n.title}</p>
                    <p className="rdb-notif-body">{n.body}</p>
                    <p className="rdb-notif-time">{n.time}</p>
                  </li>
                ))}
              </ul>
            )}
            <p className="rdb-panel-foot">
              <Link to="/inbox">Open applications inbox</Link>
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
