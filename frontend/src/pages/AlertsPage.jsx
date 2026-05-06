import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import { getStudentAlerts } from "../api/sprint7Api";

const SEVERITY_LABEL = {
  overdue: "Overdue",
  urgent: "Due this week",
  upcoming: "Due in 3 weeks",
  stalled: "Stalled",
  scheduled: "Scheduled",
  done: "Complete",
};

function severityCopy(days) {
  if (days < 0) return `${Math.abs(days)} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

export default function AlertsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getStudentAlerts()
      .then((response) => {
        setData(response);
        setError("");
      })
      .catch((e) => setError(e.message || "Unable to load alerts."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <PageHero
        eyebrow="Alerts"
        title="Deadlines and risk alerts"
        summary="Upcoming, overdue, and stalled items across all your applications."
      />

      {loading && <p className="applications-empty">Loading alerts…</p>}
      {error && <p className="applications-empty">{error}</p>}

      {data && (
        <>
          <section className="alerts-summary-grid">
            {["overdue", "urgent", "upcoming", "stalled"].map((severity) => (
              <article key={severity} className="alerts-stat-card" data-severity={severity}>
                <p className="alerts-stat-count">{data.counts?.[severity] || 0}</p>
                <p className="alerts-stat-label">{SEVERITY_LABEL[severity]}</p>
              </article>
            ))}
          </section>

          {data.alerts?.length === 0 ? (
            <section className="empty-state">
              <p>You're caught up — nothing overdue, urgent, or stalled.</p>
            </section>
          ) : (
            <section className="alerts-list">
              {data.alerts.map((alert) => (
                <article key={alert.id} className="alerts-item" data-severity={alert.severity}>
                  <div className="alerts-item-leading">
                    <span className="alerts-item-severity">{SEVERITY_LABEL[alert.severity] || alert.severity}</span>
                    <span className="alerts-item-days">
                      {alert.severity === "stalled" ? "No deadline set" : severityCopy(alert.days_relative)}
                    </span>
                  </div>
                  <div className="alerts-item-body">
                    <h3 className="alerts-item-title">{alert.title}</h3>
                    <p className="alerts-item-program">
                      {alert.program_name} · {alert.university}
                    </p>
                    {alert.task_count > 0 && (
                      <p className="alerts-item-tasks">
                        {alert.completed_task_count}/{alert.task_count} tasks complete
                      </p>
                    )}
                  </div>
                  <Link to={`/applications/${alert.application_id}`} className="button button-secondary">
                    Open application
                  </Link>
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </>
  );
}
