import { supabase } from "../lib/supabase.js";

// Keep the seeded player as the public demo account when no one is signed in.
const DEMO_USERNAME = "jd";

const TIME_ZONE = "America/New_York";
const dayFormat = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, day: "numeric" });
const monthFormat = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, month: "short" });
const closesFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

// Supabase rows use snake_case columns. These convert them into the same
// camelCase shapes as mockData.js, so the components work with either.

function toEvent(row) {
  const startsAt = new Date(row.starts_at);
  return {
    id: row.id,
    day: dayFormat.format(startsAt),
    month: monthFormat.format(startsAt).toUpperCase(),
    title: row.title,
    subtitle: row.subtitle,
    status: row.status,
    tag: row.tag,
    tagColor: row.tag_color,
    category: row.category,
    closes: `Closes ${closesFormat.format(new Date(row.closes_at))}`,
    closesAt: row.closes_at,
    volume: row.volume,
    options: row.event_options
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((o) => ({
        id: o.id,
        label: o.label,
        probability: o.probability,
        change: Number(o.change),
        probHistory: o.prob_history,
      })),
  };
}

function toLeaderboardEntry(row) {
  return {
    rank: row.rank,
    initials: row.initials,
    name: row.display_name,
    detail: row.detail,
    points: row.points,
    trend: Number(row.change_pct) >= 0 ? "up" : "down",
  };
}

function toCurrentUser(row, history) {
  const pointsHistory = history.length > 0 ? history : row.points_history;
  return {
    name: row.display_name,
    balance: row.points,
    rank: row.rank,
    changePct: Number(row.change_pct),
    peakThisMonth: Math.max(row.points, ...pointsHistory),
    pointsHistory,
  };
}

async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function signUp(email, password, username, displayName = username) {
  return run(
    supabase.auth.signUp({
      email,
      password,
      options: { data: { username, display_name: displayName } },
    })
  );
}

export async function signIn(email, password) {
  return run(supabase.auth.signInWithPassword({ email, password }));
}

export async function signOut() {
  return run(supabase.auth.signOut());
}

export async function placeBet(optionId, stake) {
  return run(
    supabase.rpc("place_bet", {
      p_option_id: optionId,
      p_stake: stake,
    })
  );
}

export async function createEvent({
  title,
  subtitle,
  category,
  tag = "NEW",
  tagColor = "secondary",
  startsAt,
  closesAt,
  options,
}) {
  return run(
    supabase.rpc("create_event", {
      p_title: title,
      p_subtitle: subtitle ?? null,
      p_category: category,
      p_tag: tag,
      p_tag_color: tagColor,
      p_starts_at: startsAt,
      p_closes_at: closesAt,
      p_options: options.map(({ label, probability }) => ({ label, probability })),
    })
  );
}

export async function settleEvent(eventId, winningOptionId) {
  return run(
    supabase.rpc("settle_event", {
      p_event_id: eventId,
      p_winning_option_id: winningOptionId,
    })
  );
}

// Loads everything the pages need, in the same shape as mockData.js.
export async function fetchAppData() {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const user = session?.user ?? null;

  const userQuery = supabase
    .from("leaderboard")
    .select("*")
    .eq(user ? "user_id" : "username", user ? user.id : DEMO_USERNAME)
    .single();

  const [eventRows, topRows, userRow] = await Promise.all([
    run(
      supabase
        .from("events")
        .select("*, event_options!event_options_event_id_fkey(*)")
        .order("id")
    ),
    run(supabase.from("leaderboard").select("*").order("rank").limit(10)),
    run(userQuery),
  ]);

  const [betRows, historyRows] = await Promise.all([
    run(
      supabase
        .from("bets")
        .select("event_options(event_id)")
        .eq("profile_id", userRow.id)
    ),
    run(
      supabase
        .from("points_history")
        .select("points")
        .eq("profile_id", userRow.id)
        .order("recorded_at")
    ),
  ]);

  return {
    events: eventRows.map(toEvent),
    leaderboard: topRows.map(toLeaderboardEntry),
    isAuthenticated: Boolean(user),
    currentUser: toCurrentUser(
      userRow,
      historyRows.map((entry) => entry.points)
    ),
    myBetEventIds: [...new Set(betRows.map((b) => b.event_options.event_id))],
  };
}
