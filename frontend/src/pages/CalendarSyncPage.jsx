import { useEffect, useState } from "react";
import PageHero from "../components/PageHero";
import { getCalendarFeedUrl, rotateCalendarFeed } from "../api/sprint7Api";

export default function CalendarSyncPage() {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [rotating, setRotating] = useState(false);

  useEffect(() => {
    getCalendarFeedUrl()
      .then((response) => {
        setFeed(response);
        setError("");
      })
      .catch((e) => setError(e.message || "Unable to load calendar feed."));
  }, []);

  async function handleCopy(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
    }
  }

  async function handleRotate() {
    if (!window.confirm("Rotate the feed token? Existing calendar subscriptions will stop receiving updates.")) {
      return;
    }
    setRotating(true);
    try {
      await rotateCalendarFeed();
      const refreshed = await getCalendarFeedUrl();
      setFeed(refreshed);
      setError("");
    } catch (e) {
      setError(e.message || "Unable to rotate feed.");
    } finally {
      setRotating(false);
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Calendar"
        title="Two-way calendar sync"
        summary="Subscribe your calendar app to this private URL. Edits to deadlines inside Atlas appear automatically on every refresh — no re-export needed."
      />

      {error && <p className="applications-empty">{error}</p>}

      {feed && (
        <section className="calendar-sync-card">
          <div className="calendar-sync-row">
            <label className="calendar-sync-label" htmlFor="atlas-feed-https">
              Subscription URL (HTTPS)
            </label>
            <div className="calendar-sync-input-wrap">
              <input
                id="atlas-feed-https"
                type="text"
                value={feed.feed_url}
                readOnly
                className="calendar-sync-input"
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                className="button button-secondary"
                onClick={() => handleCopy(feed.feed_url, "https")}
              >
                {copied === "https" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="calendar-sync-row">
            <label className="calendar-sync-label" htmlFor="atlas-feed-webcal">
              webcal:// link (Apple Calendar, most desktop clients)
            </label>
            <div className="calendar-sync-input-wrap">
              <input
                id="atlas-feed-webcal"
                type="text"
                value={feed.webcal_url}
                readOnly
                className="calendar-sync-input"
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                className="button button-secondary"
                onClick={() => handleCopy(feed.webcal_url, "webcal")}
              >
                {copied === "webcal" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <details className="calendar-sync-help">
            <summary>How to subscribe</summary>
            <ul>
              <li><strong>Google Calendar:</strong> Other calendars → From URL → paste HTTPS URL.</li>
              <li><strong>Apple Calendar:</strong> File → New Calendar Subscription → paste webcal URL.</li>
              <li><strong>Outlook:</strong> Add calendar → Subscribe from web → paste HTTPS URL.</li>
            </ul>
            <p>
              Calendar apps refresh subscribed URLs on their own cadence (Google ~1h, Apple every 15 min, Outlook ~3h),
              so any deadline edit you make in Atlas propagates without you re-exporting anything.
            </p>
          </details>

          <div className="calendar-sync-actions">
            <button
              type="button"
              className="button button-tertiary"
              onClick={handleRotate}
              disabled={rotating}
            >
              {rotating ? "Rotating…" : "Rotate token"}
            </button>
            <p className="calendar-sync-warning">
              Rotating breaks existing subscriptions. Use it if you accidentally shared the URL.
            </p>
          </div>
        </section>
      )}
    </>
  );
}
