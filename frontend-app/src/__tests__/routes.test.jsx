import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import AppRouter from "../AppRouter.jsx";

const render = (path) =>
  renderToString(
    <MemoryRouter initialEntries={[path]}>
      <AppRouter />
    </MemoryRouter>,
  );

describe("routes render", () => {
  it("landing page", () => expect(render("/")).toContain("Your timetable"));
  it("sign-in page", () => expect(render("/auth")).toContain("Welcome back"));
  it("calendar", () => expect(render("/app")).toContain("Weekly Timetable"));
  it("unknown paths render a redirect without crashing", () => expect(render("/nope")).toBe(""));
});
