import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KindMark } from "@/components/provenance";
import { Segmented } from "@/components/ui";
import { Value } from "@/components/value";
import { SettingsProvider, useSettings } from "@/lib/settings";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(cleanup);

function UnitSwitch() {
  const { update } = useSettings();
  return <button onClick={() => update({ units: { force: "lbf", mass: "kg", power: "auto", pressure: "MPa" } })}>lbf</button>;
}

describe("Value", () => {
  it("shows bounds and converts to the preferred unit", async () => {
    render(<SettingsProvider><Value v={{ value: 1859355, unit: "N", kind: "published", bound: "<=" }} /><UnitSwitch /></SettingsProvider>);
    expect(screen.getByText("≤ 1,859")).toBeTruthy();
    expect(screen.getByText("kN")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "lbf" })));
    expect(screen.getByText("≤ 418,000")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("aerion.settings.v1")!).units.force).toBe("lbf");
  });
});

describe("KindMark", () => {
  it("labels each provenance mark for assistive tech", () => {
    render(<KindMark kind="estimated" />);
    expect(screen.getByRole("img", { name: "Estimated or approximate" })).toBeTruthy();
  });
});

describe("Segmented", () => {
  it("exposes radio semantics and reports changes", () => {
    const onChange = vi.fn();
    render(<Segmented label="Scale" value="log" onChange={onChange} options={[{ value: "log", label: "Log" }, { value: "linear", label: "Linear" }]} />);
    expect(screen.getByRole("radio", { name: "Log" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Linear" }));
    expect(onChange).toHaveBeenCalledWith("linear");
  });
});
