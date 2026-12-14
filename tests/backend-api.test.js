import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/lib/supabase.js", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

import { supabase } from "../src/lib/supabase.js";
import {
  createEvent,
  fetchAppData,
  placeBet,
  settleEvent,
  signIn,
  signOut,
  signUp,
} from "../src/data/api.js";

describe("backend API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("creates an account with the supplied profile metadata", async () => {
    supabase.auth.signUp.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });

    await signUp("student@example.com", "password", "hokie", "Hokie Student");

    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: "student@example.com",
      password: "password",
      options: { data: { username: "hokie", display_name: "Hokie Student" } },
    });
  });

  it("uses Supabase Auth for sign-in and sign-out", async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
    supabase.auth.signOut.mockResolvedValue({ data: {}, error: null });

    await signIn("student@example.com", "password");
    await signOut();

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "student@example.com",
      password: "password",
    });
    expect(supabase.auth.signOut).toHaveBeenCalledOnce();
  });

  it("loads ten ranked players for the leaderboard", async () => {
    const leaderboardRows = Array.from({ length: 10 }, (_, index) => ({
      id: `profile-${index + 1}`,
      username: `player-${index + 1}`,
      display_name: `Player ${index + 1}`,
      initials: "PL",
      detail: "Student",
      points: 10000 - index * 100,
      change_pct: 1,
      rank: index + 1,
    }));
    const userRow = {
      id: "demo-profile",
      username: "jd",
      display_name: "JD",
      points: 2480,
      change_pct: 12.4,
      rank: 47,
      points_history: [],
    };
    const queries = [];

    supabase.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.from.mockImplementation((table) => {
      const query = {
        table,
        limitValue: null,
        isSingle: false,
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: (value) => {
          query.limitValue = value;
          return query;
        },
        single: () => {
          query.isSingle = true;
          return query;
        },
        then: (resolve, reject) => {
          let data = [];
          if (table === "leaderboard") {
            data = query.isSingle
              ? userRow
              : leaderboardRows.slice(0, query.limitValue);
          }
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      queries.push(query);
      return query;
    });

    const data = await fetchAppData();
    const rankedQuery = queries.find((query) => query.table === "leaderboard" && query.limitValue);

    expect(rankedQuery.limitValue).toBe(10);
    expect(data.leaderboard).toHaveLength(10);
  });

  it("places bets through the atomic database function", async () => {
    supabase.rpc.mockResolvedValue({ data: { id: 12 }, error: null });

    await placeBet(7, 25);

    expect(supabase.rpc).toHaveBeenCalledWith("place_bet", {
      p_option_id: 7,
      p_stake: 25,
    });
  });

  it("sends event options and settlement details to the admin functions", async () => {
    supabase.rpc.mockResolvedValue({ data: 4, error: null });

    await createEvent({
      title: "VT wins",
      category: "Sports",
      startsAt: "2027-01-01T12:00:00Z",
      closesAt: "2027-01-02T12:00:00Z",
      options: [
        { label: "Yes", probability: 60 },
        { label: "No", probability: 40 },
      ],
    });
    await settleEvent(4, 8);

    expect(supabase.rpc).toHaveBeenNthCalledWith(1, "create_event", {
      p_title: "VT wins",
      p_subtitle: null,
      p_category: "Sports",
      p_tag: "NEW",
      p_tag_color: "secondary",
      p_starts_at: "2027-01-01T12:00:00Z",
      p_closes_at: "2027-01-02T12:00:00Z",
      p_options: [
        { label: "Yes", probability: 60 },
        { label: "No", probability: 40 },
      ],
    });
    expect(supabase.rpc).toHaveBeenNthCalledWith(2, "settle_event", {
      p_event_id: 4,
      p_winning_option_id: 8,
    });
  });

  it("surfaces database errors instead of hiding them", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: new Error("Insufficient balance"),
    });

    await expect(placeBet(7, 25)).rejects.toThrow("Insufficient balance");
  });
});
