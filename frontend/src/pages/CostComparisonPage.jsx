import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../components/PageHero";
import { getCostComparison } from "../api/sprint7Api";

function fmtMoney(value) {
  if (value === null || value === undefined) return "—";
  if (value === 0) return "$0";
  return `$${Number(value).toLocaleString()}`;
}

export default function CostComparisonPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getCostComparison()
      .then((response) => {
        setData(response);
        setError("");
      })
      .catch((e) => setError(e.message || "Unable to load cost data."))
      .finally(() => setLoading(false));
  }, []);

  const summary = data?.rows?.length
    ? `Across ${data.rows.length} shortlisted program${data.rows.length === 1 ? "" : "s"}, ranked by net cost.`
    : "Shortlist a few programs to compare their total cost of attendance.";

  return (
    <>
      <PageHero eyebrow="Cost" title="Cost estimation and comparison" summary={summary} />

      {loading && <p className="applications-empty">Calculating…</p>}
      {error && <p className="applications-empty">{error}</p>}

      {data && data.rows?.length === 0 && (
        <section className="empty-state">
          <p>Nothing in your shortlist yet.</p>
          <Link to="/discovery" className="button">Browse programs</Link>
        </section>
      )}

      {data && data.rows?.length > 0 && (
        <section className="cost-table-wrap">
          <table className="cost-table">
            <thead>
              <tr>
                <th scope="col">Program</th>
                <th scope="col">Tuition</th>
                <th scope="col">Living</th>
                <th scope="col">Travel</th>
                <th scope="col">Scholarship</th>
                <th scope="col">Total</th>
                <th scope="col">Net cost</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => {
                const isBest = row.program_id === data.best_program_id;
                return (
                  <tr key={row.program_id} data-best={isBest ? "true" : "false"}>
                    <th scope="row">
                      <div className="cost-table-program">
                        <span className="cost-table-program-name">{row.program_name}</span>
                        <span className="cost-table-program-uni">{row.university} · {row.country}</span>
                        {isBest && <span className="cost-table-badge">Best net cost</span>}
                      </div>
                    </th>
                    <td>{fmtMoney(row.tuition)}</td>
                    <td>{fmtMoney(row.living_cost)}</td>
                    <td>{fmtMoney(row.travel_cost)}</td>
                    <td className="cost-table-scholarship">−{fmtMoney(row.scholarship_amount)}</td>
                    <td>{fmtMoney(row.total_cost)}</td>
                    <td className="cost-table-net">{fmtMoney(row.net_cost)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="cost-table-footnote">
            Net cost = tuition + living + travel − scholarship. Scholarship and deposit values are pulled from
            offers issued on each application; programs without an application show $0 scholarship.
          </p>
        </section>
      )}
    </>
  );
}
