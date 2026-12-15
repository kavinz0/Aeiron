import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "@/lib/markdown";

const html = (t: string) => renderToStaticMarkup(<Markdown text={t} />);

describe("Markdown", () => {
  it("renders the supported subset", () => {
    const h = html("# Title\n\nSome **bold** and `F = mdot ve`.\n\n- one\n- two\n\n1. a\n2. b\n\n```\nraw *text*\n```");
    expect(h).toContain("<h2");
    expect(h).toContain("<strong");
    expect(h).toContain("<code");
    expect(h).toMatch(/<ul[^>]*><li>one<\/li><li>two<\/li><\/ul>/);
    expect(h).toContain("<ol");
    expect(h).toContain("raw *text*");
  });
  it("never passes user markup through and only links http(s)", () => {
    const h = html("<script>alert(1)</script> [x](javascript:alert(1)) [nasa](https://ntrs.nasa.gov/citations/1)");
    expect(h).not.toContain("<script>");
    expect(h).not.toContain('href="javascript');
    expect(h).toContain('href="https://ntrs.nasa.gov/citations/1"');
  });
});
