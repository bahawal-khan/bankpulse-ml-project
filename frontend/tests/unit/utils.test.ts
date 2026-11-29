import { describe, expect, it } from "vitest";
import { parseCsv, toCsv, pct, eur } from "@/lib/utils";

describe("parseCsv", () => {
  it("reads comma separated files and lower-cases headers", () => {
    const r = parseCsv("Age,Job\n41,management\n30,student\n");
    expect(r).toEqual([{ age: "41", job: "management" }, { age: "30", job: "student" }]);
  });
  it("detects semicolon separators", () => {
    expect(parseCsv("age;job\n41;management")[0]).toEqual({ age: "41", job: "management" });
  });
  it("handles quotes, embedded commas, CRLF, BOM and blank lines", () => {
    const r = parseCsv('﻿name,job\r\n"Khan, Bahawal","a ""b"" c"\r\n\r\n');
    expect(r).toEqual([{ name: "Khan, Bahawal", job: 'a "b" c' }]);
  });
  it("returns [] for empty input", () => {
    expect(parseCsv("")).toEqual([]);
    expect(parseCsv("only,header")).toEqual([]);
  });
  it("fills missing cells with empty strings", () => {
    expect(parseCsv("a,b,c\n1,2")[0]).toEqual({ a: "1", b: "2", c: "" });
  });
  it("does not choke on a large file", () => {
    const row = "41,management,married,tertiary,no,1500,no,no,cellular,15,may,2,-1,0,unknown\n";
    const t0 = Date.now();
    const r = parseCsv("age,job,marital,education,default,balance,housing,loan,contact,day,month,campaign,pdays,previous,poutcome\n" + row.repeat(5000));
    expect(r.length).toBe(5000);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

describe("toCsv (CSV / formula injection guard)", () => {
  it("prefixes dangerous text cells so spreadsheets do not run them", () => {
    const out = toCsv([{ a: "=HYPERLINK(\"http://evil\")", b: "+1+1", c: "-2+3", d: "@SUM(A1)", e: "\tcmd", f: "normal" }]);
    const line = out.split("\n")[1];
    expect(line).toContain("'=HYPERLINK");
    expect(line).toContain("'+1+1");
    expect(line).toContain("'-2+3");
    expect(line).toContain("'@SUM(A1)");
    expect(line).toContain("normal");
    expect(line).not.toMatch(/(^|,)=/);
  });
  it("leaves real numbers alone, including negative ones", () => {
    const out = toCsv([{ pdays: -1, balance: 1500, p: 0.62 }]).split("\n")[1];
    expect(out).toBe("-1,1500,0.62");
  });
  it("quotes commas, quotes and new lines", () => {
    const out = toCsv([{ a: 'x,"y"', b: "l1\nl2" }]).split("\n");
    expect(out[1].startsWith('"x,""y"""')).toBe(true);
    expect(toCsv([{ a: "l1\nl2" }])).toContain('"l1\nl2"');
  });
  it("returns an empty string for no rows", () => { expect(toCsv([])).toBe(""); });
  it("null and undefined become empty cells", () => { expect(toCsv([{ a: null, b: undefined, c: 1 }]).split("\n")[1]).toBe(",,1"); });
});

describe("formatters", () => {
  it("formats percentages and euros", () => {
    expect(pct(0.1234)).toBe("12.3%");
    expect(pct(0.5, 0)).toBe("50%");
    expect(eur(1500)).toContain("1,500");
  });
});
