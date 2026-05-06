import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import { getStudentOffers } from "../api/sprint7Api";

const OUTCOME_LABEL = {
  admit: "Admitted",
  waitlist: "Waitlisted",
  reject: "Not admitted",
};

function fmtMoney(value) {
  if (value === null || value === undefined) return "—";
  if (value === 0) return "$0";
  return `$${Number(value).toLocaleString()}`;
}

function fmtDate(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return value;
  }
}

export default function OfferComparisonPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getStudentOffers()
      .then((response) => {
        setData(response);
        setError("");
      })
      .catch((e) => setError(e.message || "Unable to load offers."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <PageHero
        eyebrow="Offers"
        title="Compare your offers"
        summary="Side-by-side view of every admit and waitlist with scholarship, deposit, and net cost."
      />

      {loading && <p className="applications-empty">Loading offers…</p>}
      {error && <p className="applications-empty">{error}</p>}

      {data && data.offers?.length === 0 && (
        <section className="empty-state">
          <p>No decisions have come in yet. We'll surface them here as soon as recruiters issue offers.</p>
          <Link to="/applications" className="button">Back to Applications</Link>
        </section>
      )}

      {data && data.offers?.length > 0 && (
        <section className="offers-grid">
          {data.offers.map((offer) => {
            const isBest = offer.application_id === data.best_net_cost_application_id;
            return (
              <article
                key={offer.application_id}
                className="offers-card"
                data-outcome={offer.decision_outcome}
                data-best={isBest ? "true" : "false"}
              >
                <header className="offers-card-header">
                  <div>
                    <p className="offers-card-eyebrow">{OUTCOME_LABEL[offer.decision_outcome] || offer.decision_outcome}</p>
                    <h3 className="offers-card-title">{offer.program_name}</h3>
                    <p className="offers-card-subtitle">{offer.university} · {offer.country}</p>
                  </div>
                  {isBest && <span className="offers-card-badge">Best net cost</span>}
                </header>

                <dl className="offers-card-stats">
                  <div>
                    <dt>Tuition</dt>
                    <dd>{fmtMoney(offer.tuition)}</dd>
                  </div>
                  <div>
                    <dt>Living cost</dt>
                    <dd>{fmtMoney(offer.living_cost)}</dd>
                  </div>
                  <div>
                    <dt>Travel</dt>
                    <dd>{fmtMoney(offer.travel_cost)}</dd>
                  </div>
                  <div>
                    <dt>Scholarship</dt>
                    <dd className="offers-card-scholarship">−{fmtMoney(offer.scholarship_amount)}</dd>
                  </div>
                  <div className="offers-card-stats-net">
                    <dt>Net cost</dt>
                    <dd>{fmtMoney(offer.net_cost)}</dd>
                  </div>
                </dl>

                <dl className="offers-card-meta">
                  <div>
                    <dt>Decision date</dt>
                    <dd>{fmtDate(offer.decision_date)}</dd>
                  </div>
                  <div>
                    <dt>Deposit</dt>
                    <dd>{fmtMoney(offer.deposit_amount)}</dd>
                  </div>
                  <div>
                    <dt>Deposit due</dt>
                    <dd>{fmtDate(offer.deposit_deadline)}</dd>
                  </div>
                </dl>

                <Link to={`/applications/${offer.application_id}`} className="button button-secondary">
                  Open application
                </Link>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}
