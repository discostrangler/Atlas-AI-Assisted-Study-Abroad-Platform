import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import AuthPage from "../AuthPage";

vi.mock("../../api/profileApi", () => ({
  login: vi.fn(),
  getCurrentProfile: vi.fn(),
  createAdminOnboarding: vi.fn(),
  createRecruiterOnboarding: vi.fn(),
  createStudentOnboarding: vi.fn(),
}));

import { getCurrentProfile, login } from "../../api/profileApi";


function renderAuth(overrides = {}) {
  const props = {
    onAuthenticated: vi.fn(),
    theme: "bright",
    onToggleTheme: vi.fn(),
    ...overrides,
  };
  render(<AuthPage {...props} />);
  return props;
}

function getLoginSubmitButton() {
  const buttons = screen.getAllByRole("button", { name: /^Log In$/i });
  const submit = buttons.find((button) => button.getAttribute("type") === "submit");
  if (!submit) throw new Error("login submit button not found");
  return submit;
}


describe("AuthPage login flow", () => {
  it("renders the login form (submit button + email + password fields)", () => {
    renderAuth();
    expect(getLoginSubmitButton()).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email$/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/)).toBeInTheDocument();
  });

  it("does not call login when password is empty (HTML required + client guard)", async () => {
    const user = userEvent.setup();
    const { onAuthenticated } = renderAuth();

    await user.type(screen.getByLabelText(/^Email$/), "user@test.local");
    // password left blank — required attribute prevents submit
    await user.click(getLoginSubmitButton());

    expect(login).not.toHaveBeenCalled();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("calls onAuthenticated with the current profile on successful login", async () => {
    login.mockResolvedValue({ logged_in: true, user_id: 7, password_set: false });
    getCurrentProfile.mockResolvedValue({ id: 7, email: "user@test.local", role: "student" });
    const user = userEvent.setup();
    const { onAuthenticated } = renderAuth();

    await user.type(screen.getByLabelText(/^Email$/), "user@test.local");
    await user.type(screen.getByLabelText(/^Password$/), "changeme123");
    await user.click(getLoginSubmitButton());

    await vi.waitFor(() => {
      expect(login).toHaveBeenCalledWith({ email: "user@test.local", password: "changeme123" });
      expect(onAuthenticated).toHaveBeenCalledWith({
        id: 7,
        email: "user@test.local",
        role: "student",
      });
    });
  });

  it("shows the backend error message on a wrong-password 401", async () => {
    login.mockRejectedValue(new Error("Incorrect password"));
    const user = userEvent.setup();
    const { onAuthenticated } = renderAuth();

    await user.type(screen.getByLabelText(/^Email$/), "user@test.local");
    await user.type(screen.getByLabelText(/^Password$/), "wrong-pass");
    await user.click(getLoginSubmitButton());

    expect(await screen.findByText("Incorrect password")).toBeInTheDocument();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });

  it("shows the backend error message on a deactivated-account 403", async () => {
    login.mockRejectedValue(new Error("Account is deactivated"));
    const user = userEvent.setup();
    renderAuth();

    await user.type(screen.getByLabelText(/^Email$/), "user@test.local");
    await user.type(screen.getByLabelText(/^Password$/), "changeme123");
    await user.click(getLoginSubmitButton());

    expect(await screen.findByText("Account is deactivated")).toBeInTheDocument();
  });
});
