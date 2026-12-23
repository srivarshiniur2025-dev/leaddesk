import { describe, expect, it } from "vitest";
import { toCsv, toCsvField } from "@/lib/utils/csv";

describe("toCsvField", () => {
  it("wraps every value in double quotes", () => {
    expect(toCsvField("Asha Rao")).toBe('"Asha Rao"');
    expect(toCsvField("")).toBe('""');
  });

  it("keeps commas inside the cell", () => {
    expect(toCsvField("Rao, Asha")).toBe('"Rao, Asha"');
  });

  it("doubles double quotes", () => {
    expect(toCsvField('The "Best" Co')).toBe('"The ""Best"" Co"');
    expect(toCsvField('"')).toBe('""""');
  });

  it("keeps line breaks inside the cell", () => {
    expect(toCsvField("Line 1\nLine 2\r\nLine 3")).toBe('"Line 1\nLine 2\r\nLine 3"');
  });

  it.each([
    ["=", "=HYPERLINK(\"http://evil.example\",\"Click\")"],
    ["+", "+SUM(A1:A9)"],
    ["-", "-2+3"],
    ["@", "@SUM(A1)"],
    ["tab", "\t=1+1"],
    ["carriage return", "\r=1+1"],
  ])("stops a value starting with %s from running as a formula", (_trigger, value) => {
    const field = toCsvField(value);

    expect(field.startsWith(`"'`)).toBe(true);
    expect(field).toBe(`"'${value.replaceAll('"', '""')}"`);
  });

  it("leaves values that only contain those characters later on unchanged", () => {
    expect(toCsvField("a=b+c-d@e")).toBe('"a=b+c-d@e"');
    expect(toCsvField("asha@example.com")).toBe('"asha@example.com"');
    expect(toCsvField("2026-03-01T09:00:00.000Z")).toBe('"2026-03-01T09:00:00.000Z"');
  });
});

describe("toCsv", () => {
  it("separates fields with commas and ends every row with CRLF", () => {
    expect(
      toCsv([
        ["name", "email"],
        ["Asha", "asha@example.com"],
      ]),
    ).toBe('"name","email"\r\n"Asha","asha@example.com"\r\n');
  });

  it("returns an empty string for no rows", () => {
    expect(toCsv([])).toBe("");
  });
});
