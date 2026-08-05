import { describe, expect, it } from "vitest";

import { contentDispositionAttachment } from "~~/server/utils/content-disposition";

describe("contentDispositionAttachment", () => {
  it.each([
    {
      case: "a plain ASCII name passes through both parameters unchanged",
      filename: "users.json",
      expected: `attachment; filename="users.json"; filename*=UTF-8''users.json`,
    },
    {
      case: "quotes and backslashes cannot break the quoted-string fallback",
      filename: 'we"ird\\name.csv',
      expected: `attachment; filename="we_ird_name.csv"; filename*=UTF-8''we%22ird%5Cname.csv`,
    },
    {
      case: "a non-Latin-1 (Japanese) name stays header-safe via percent-encoding",
      filename: "注文.json",
      expected: `attachment; filename="__.json"; filename*=UTF-8''%E6%B3%A8%E6%96%87.json`,
    },
    {
      case: "spaces survive the fallback and are percent-encoded in filename*",
      filename: "my export.csv",
      expected: `attachment; filename="my export.csv"; filename*=UTF-8''my%20export.csv`,
    },
    {
      case: "characters encodeURIComponent leaves bare but RFC 5987 forbids get encoded",
      filename: "a'b(c)d*e.json",
      expected: `attachment; filename="a'b(c)d*e.json"; filename*=UTF-8''a%27b%28c%29d%2Ae.json`,
    },
  ])("$case", ({ filename, expected }) => {
    expect(contentDispositionAttachment(filename)).toBe(expected);
  });

  it("never emits characters Node's setHeader rejects (above U+00FF)", () => {
    const header = contentDispositionAttachment('данные "отчёт".csv');

    expect([...header].every((character) => character.charCodeAt(0) <= 0xff)).toBe(true);
  });
});
