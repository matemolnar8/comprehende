# Example review.json

Optional sample with parts, citations, `lookFor`, `attention`, `questions`, `focus`, `notes`, `fileNotes`, and `dependsOn`.

```json
{
  "version": 1,
  "source": {
    "baseRef": "origin/main",
    "headRef": "HEAD",
    "range": "origin/main...HEAD",
    "baseSha": "3f1c0a9d2b8e4c6f7a1b2c3d4e5f60718293a4b5",
    "headSha": "9b8a7c6d5e4f30211fedcba9876543210fedcba9"
  },
  "size": "small",
  "title": "HttpOnly session cookies",
  "why": "[#12](source:s1) requires HttpOnly login cookies.",
  "summary": "`setCookie` sets HttpOnly cookies for login; README documents it.",
  "parts": [
    { "name": "Cookie", "summary": "`setCookie` sets HttpOnly cookies for login." },
    { "name": "README", "summary": "Documents the cookie options." }
  ],
  "sources": [
    {
      "id": "s1",
      "kind": "ticket",
      "label": "#12",
      "title": "HttpOnly cookies",
      "gist": "Keep session cookies unreadable by scripts.",
      "part": "Cookie"
    }
  ],
  "lookFor": ["[#12](source:s1) asks logout to clear the cookie; `logout.ts` is untouched."],
  "groups": [
    {
      "id": "cookie",
      "title": "Cookie helper",
      "summary": "`setCookie` enforces HttpOnly and its test checks it.",
      "part": "Cookie",
      "attention": {
        "kind": "contract",
        "note": "`setCookie` throws on `httpOnly: false`, breaking script-readable callers."
      },
      "questions": ["Why default `SameSite` to `Lax` over `Strict`?"],
      "fileNotes": {
        "src/session.ts": "Adds `setCookie`; defaults `SameSite=Lax`.",
        "src/session.test.ts": "Checks `httpOnly: false` throws."
      },
      "suggestedOrder": 0,
      "hunkRefs": ["src/session.ts", "src/session.test.ts"]
    },
    {
      "id": "login",
      "title": "Login route",
      "why": "[#12](source:s1) requires one cookie path.",
      "summary": "`login.ts` calls `setCookie`.",
      "part": "Cookie",
      "sources": ["s1"],
      "focus": [
        {
          "path": "src/login.ts",
          "side": "new",
          "start": 40,
          "end": 52,
          "caption": "Check which `remember` value reaches `setCookie`."
        }
      ],
      "notes": [
        {
          "path": "src/login.ts",
          "side": "new",
          "line": 47,
          "body": "`remember` maps to `persistent` (`Max-Age`)."
        }
      ],
      "dependsOn": ["cookie"],
      "suggestedOrder": 1,
      "hunkRefs": ["src/login.ts"]
    },
    {
      "id": "docs",
      "title": "README",
      "summary": "Documents cookie options.",
      "part": "README",
      "suggestedOrder": 2,
      "hunkRefs": ["README.md"]
    }
  ]
}
```
