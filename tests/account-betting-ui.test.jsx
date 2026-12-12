import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../src/lib/supabase.js", () => ({
  supabase: {},
  supabaseConfigError: null,
}));

vi.mock("../src/data/api.js", () => ({
  fetchAppData: vi.fn(),
  placeBet: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
}));

import { fetchAppData, placeBet, signUp } from "../src/data/api.js";
import { DataProvider } from "../src/data/DataProvider.jsx";
import EventCard from "../src/components/EventCard.jsx";

const event = {
  id: 8,
  title: "VT wins",
  subtitle: "Local test",
  status: "open",
  closesAt: new Date(Date.now() + 60_000).toISOString(),
  closes: "Closes soon",
  category: "Sports",
  tag: "NEW",
  tagColor: "secondary",
  volume: 0,
  options: [
    { id: 77, label: "VT", probability: 60, change: 0, probHistory: [] },
    { id: 78, label: "UVA", probability: 40, change: 0, probHistory: [] },
  ],
};

function makeData({ isAuthenticated = false, balance = 1000 } = {}) {
  return {
    events: [event],
    leaderboard: [],
    currentUser: {
      name: "Student",
      balance,
      rank: 1,
      changePct: 0,
      peakThisMonth: balance,
      pointsHistory: [balance],
    },
    myBetEventIds: [],
    isAuthenticated,
  };
}

function renderApp() {
  return render(
    <DataProvider>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<EventCard event={event} />} />
        </Routes>
      </MemoryRouter>
    </DataProvider>
  );
}

describe("account and betting UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an account and refreshes the signed-in state", async () => {
    const user = userEvent.setup();
    fetchAppData
      .mockResolvedValueOnce(makeData())
      .mockResolvedValueOnce(makeData({ isAuthenticated: true }));
    signUp.mockResolvedValue({ session: { access_token: "test-session" } });

    renderApp();
    await user.click(await screen.findByText("Sign in / Sign up"));
    await user.click(screen.getByRole("button", { name: /New here/ }));
    await user.type(screen.getByLabelText("Username"), "student");
    await user.type(screen.getByLabelText("Email"), "student@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(signUp).toHaveBeenCalledWith(
      "student@example.com",
      "password123",
      "student",
      "student"
    );
    expect(await screen.findByText("Hi, Student")).toBeInTheDocument();
  });

  it("places a selected option bet and reloads the account balance", async () => {
    const user = userEvent.setup();
    fetchAppData
      .mockResolvedValueOnce(makeData({ isAuthenticated: true }))
      .mockResolvedValueOnce(makeData({ isAuthenticated: true, balance: 750 }));
    placeBet.mockResolvedValue({ id: 12 });

    renderApp();
    await user.click(await screen.findByRole("button", { name: /VT/ }));
    await user.clear(screen.getByLabelText("Stake in points"));
    await user.type(screen.getByLabelText("Stake in points"), "250");
    await user.click(screen.getByRole("button", { name: "Place VT bet" }));

    expect(placeBet).toHaveBeenCalledWith(77, 250);
    expect(await screen.findByText("Bet placed on VT for 250 points.")).toBeInTheDocument();
    expect(await screen.findByText("750")).toBeInTheDocument();
  });
});
