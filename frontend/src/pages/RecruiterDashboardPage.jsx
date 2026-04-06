import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import {
  RECRUITER_DASHBOARD_ACTIVITY,
  RECRUITER_DASHBOARD_DEADLINES,
  RECRUITER_DASHBOARD_NOTIFICATIONS,
  RECRUITER_DASHBOARD_STATS,
  RECRUITER_DASHBOARD_TASKS,
} from "../data/recruiterMockDashboard";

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

export default function RecruiterDashboardPage({ currentUser }) {
  const school = currentUser?.profile?.university_name || "Your institution";

  return (
    <>
      <PageHero
        eyebrow="Recruiter"
        title="Dashboard"
        summary={`Overview for ${school}: metrics, tasks, recent activity, upcoming deadlines, and notifications.`}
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

      <div className="rdb-grid">
        {RECRUITER_DASHBOARD_STATS.map((s) => (
          <article key={s.id} className="rdb-stat-card">
            <p className="rdb-stat-label">{s.label}</p>
            <p className="rdb-stat-value">{s.value}</p>
            <p className="rdb-stat-hint">{s.hint}</p>
          </article>
        ))}
      </div>

      <div className="rdb-layout">
        <div className="rdb-layout-main">
          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Task queue</h2>
              <p className="rdb-panel-sub">What needs action soon</p>
            </div>
            <ul className="rdb-task-list">
              {RECRUITER_DASHBOARD_TASKS.map((t) => (
                <li key={t.id} className={`rdb-task-row ${t.urgent ? "rdb-task-row--urgent" : ""}`}>
                  <div>
                    <p className="rdb-task-title">{t.title}</p>
                    <p className="rdb-task-meta">{t.meta}</p>
                    <p className="rdb-task-due">{t.due}</p>
                  </div>
                  <button type="button" className="button button-secondary">
                    Open
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Activity feed</h2>
              <p className="rdb-panel-sub">Recent changes across programs and reviews</p>
            </div>
            <ul className="rdb-activity-list">
              {RECRUITER_DASHBOARD_ACTIVITY.map((a) => (
                <li key={a.id} className="rdb-activity-row">
                  <ActivityIcon type={a.type} />
                  <div className="rdb-activity-body">
                    <p className="rdb-activity-text">{a.text}</p>
                    <p className="rdb-activity-time">{a.time}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="rdb-layout-aside" aria-label="Deadlines and notifications">
          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Key deadlines</h2>
              <p className="rdb-panel-sub">Next milestones on the calendar</p>
            </div>
            <ol className="rdb-deadline-list">
              {RECRUITER_DASHBOARD_DEADLINES.map((d) => (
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
            <p className="rdb-panel-foot">
              <Link to="/listings">View all listings</Link>
            </p>
          </section>

          <section className="planner-panel rdb-panel">
            <div className="rdb-panel-head">
              <h2 className="rdb-section-title">Notifications</h2>
              <p className="rdb-panel-sub">LOR status, system messages, committee notes</p>
            </div>
            <ul className="rdb-notif-list">
              {RECRUITER_DASHBOARD_NOTIFICATIONS.map((n) => (
                <li key={n.id} className={`rdb-notif-item ${n.unread ? "rdb-notif-item--unread" : ""}`}>
                  <p className="rdb-notif-title">{n.title}</p>
                  <p className="rdb-notif-body">{n.body}</p>
                  <p className="rdb-notif-time">{n.time}</p>
                </li>
              ))}
            </ul>
            <p className="rdb-panel-foot">
              <Link to="/inbox">Open applications inbox</Link>
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
