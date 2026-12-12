import { useState } from "react";
import { useData } from "../data/DataProvider.jsx";
import { placeBet } from "../data/api.js";
import Sparkline from "./Sparkline.jsx";
import "./EventCard.css";

const OPTION_COLORS = ["secondary", "primary", "accent"];

export default function EventCard({ event }) {
  const appData = useData();
  const backendConfigured = appData?.backendConfigured ?? false;
  const currentUser = appData?.currentUser;
  const isAuthenticated = appData?.isAuthenticated ?? false;
  const refresh = appData?.refresh;
  const [selected, setSelected] = useState(null);
  const [stake, setStake] = useState("100");
  const [betMessage, setBetMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const selectedOption = event.options.find((option) => option.label === selected);
  const eventIsOpen =
    event.status === "open" &&
    Number.isFinite(Date.parse(event.closesAt)) &&
    Date.parse(event.closesAt) > Date.now();

  const toggleOption = (label) => {
    setSelected((prev) => (prev === label ? null : label));
    setBetMessage("");
  };

  async function handleBetSubmit(submitEvent) {
    submitEvent.preventDefault();
    const amount = Number(stake);
    if (!selectedOption?.id || !Number.isInteger(amount) || amount <= 0) {
      setBetMessage("Select an option and enter a positive whole-number stake.");
      return;
    }
    if (amount > currentUser.balance) {
      setBetMessage("Your stake is greater than your balance.");
      return;
    }

    setSubmitting(true);
    setBetMessage("");
    try {
      await placeBet(selectedOption.id, amount);
    } catch (requestError) {
      setBetMessage(requestError.message);
      setSubmitting(false);
      return;
    }

    setBetMessage(`Bet placed on ${selectedOption.label} for ${amount} points.`);
    setSubmitting(false);
    try {
      await refresh();
    } catch (refreshError) {
      setBetMessage(`Bet placed, but account data could not refresh: ${refreshError.message}`);
    }
  };

  return (
    <div className="card ev-card">
      <div className="ev-card-header">
        <span className={`ev-tag ev-tag--${event.tagColor}`}>{event.tag}</span>
        <span className="muted ev-category">{event.category}</span>
      </div>

      <h3 className="ev-card-title">{event.title}</h3>
      <p className="muted ev-card-subtitle">{event.subtitle}</p>

      {event.options.length > 0 && (
        <div className="ev-options">
          {event.options.map((opt, i) => {
            const color = OPTION_COLORS[i % OPTION_COLORS.length];
            const isSelected = selected === opt.label;
            return (
              <button
                key={opt.label}
                type="button"
                className={`ev-option${isSelected ? " ev-option--selected" : ""}`}
                onClick={() => toggleOption(opt.label)}
                aria-pressed={isSelected}
                disabled={backendConfigured && event.status === "open" && !eventIsOpen}
              >
                <div className="ev-option-top">
                  <span className="ev-option-label">{opt.label}</span>
                  <span className="ev-option-pct" style={{ color: `var(--color-${color})` }}>
                    {opt.probability}%
                  </span>
                </div>

                <div className="ev-option-bar-track">
                  <div
                    className="ev-option-bar-fill"
                    style={{ width: `${opt.probability}%`, backgroundColor: `var(--color-${color})` }}
                  />
                </div>

                <div className="ev-option-bottom">
                  <Sparkline data={opt.probHistory} color={color} />
                  <span className={`ev-option-change ev-option-change--${opt.change >= 0 ? "up" : "down"}`}>
                    {opt.change >= 0 ? "▲" : "▼"} {Math.abs(opt.change).toFixed(1)}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="ev-bet-panel">
          {!backendConfigured ? (
            <p className="muted">Connect Supabase to place a bet.</p>
          ) : !isAuthenticated ? (
            <p className="muted">Sign in above to place a bet.</p>
          ) : !eventIsOpen ? (
            <p className="muted">Betting is closed for this event.</p>
          ) : (
            <form onSubmit={handleBetSubmit}>
              <label htmlFor={`stake-${event.id}`}>Stake in points</label>
              <div className="ev-bet-controls">
                <input
                  id={`stake-${event.id}`}
                  type="number"
                  min="1"
                  max={currentUser.balance}
                  step="1"
                  value={stake}
                  onChange={(inputEvent) => setStake(inputEvent.target.value)}
                  required
                />
                <button type="submit" disabled={submitting || !selectedOption?.id}>
                  {submitting ? "Placing…" : `Place ${selectedOption.label} bet`}
                </button>
              </div>
            </form>
          )}
          {betMessage && <p className="ev-bet-message" role="status">{betMessage}</p>}
        </div>
      )}

      <div className="ev-card-footer">
        <span className="muted">{event.closes}</span>
        <span className="muted">{event.volume.toLocaleString()} pts traded</span>
      </div>
    </div>
  );
}
