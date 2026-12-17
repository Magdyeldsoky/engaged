import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

const TOKEN = process.env.GITHUB_TOKEN || "";
const REPO = process.env.WISHES_REPO || "";
const PATH = process.env.WISHES_PATH || "data/wishes.json";
const ADMIN = process.env.WISHES_ADMIN_PASSPHRASE || "";
const API = `https://api.github.com/repos/${REPO}/contents/${PATH}`;
const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
};

type Wish = { id: string; name: string; message: string; at: string };

function withId(wish: any, index: number): Wish {
  return {
    id: String(wish?.id || wish?.at || `w${index}`),
    name: String(wish?.name || ""),
    message: String(wish?.message || ""),
    at: String(wish?.at || ""),
  };
}

async function readWishes(): Promise<{ wishes: Wish[]; sha?: string }> {
  const res = await fetch(API, { headers: HEADERS, cache: "no-store" });
  if (res.status === 404) return { wishes: [] };
  if (!res.ok) throw new Error("read " + res.status);
  const json = await res.json();
  const text = Buffer.from(json.content || "", "base64").toString("utf8");
  try {
    const parsed = JSON.parse(text || "[]");
    const list = Array.isArray(parsed) ? parsed : [];
    return { wishes: list.map(withId), sha: json.sha };
  } catch {
    return { wishes: [], sha: json.sha };
  }
}

async function writeWishes(wishes: Wish[], sha?: string) {
  const body: Record<string, unknown> = {
    message: "wish",
    content: Buffer.from(JSON.stringify(wishes, null, 1), "utf8").toString("base64"),
  };
  if (sha) body.sha = sha;
  const res = await fetch(API, {
    method: "PUT",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("write " + res.status);
}

function isAdmin(pass: unknown) {
  return Boolean(ADMIN) && String(pass || "") === ADMIN;
}

export async function GET() {
  try {
    const { wishes } = await readWishes();
    return NextResponse.json({ ok: true, wishes });
  } catch {
    return NextResponse.json({ ok: true, wishes: [] });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = String(body?.action || "create");

    if (action === "check") {
      return isAdmin(body?.pass)
        ? NextResponse.json({ ok: true })
        : NextResponse.json({ ok: false, err: "pass" }, { status: 401 });
    }

    if (action === "delete" || action === "update") {
      if (!isAdmin(body?.pass)) {
        return NextResponse.json({ ok: false, err: "pass" }, { status: 401 });
      }
      const { wishes, sha } = await readWishes();
      const id = String(body?.id || "");

      if (action === "delete") {
        const next = wishes.filter((w) => w.id !== id);
        if (next.length === wishes.length) {
          return NextResponse.json({ ok: false, err: "missing" }, { status: 404 });
        }
        await writeWishes(next, sha);
        return NextResponse.json({ ok: true, wishes: next });
      }

      const name = String(body?.name || "").trim().slice(0, 80);
      const message = String(body?.message || "").trim().slice(0, 500);
      if (!message) return NextResponse.json({ ok: false, err: "empty" }, { status: 400 });
      let found = false;
      const next = wishes.map((w) => {
        if (w.id !== id) return w;
        found = true;
        return { ...w, name, message };
      });
      if (!found) return NextResponse.json({ ok: false, err: "missing" }, { status: 404 });
      await writeWishes(next, sha);
      return NextResponse.json({ ok: true, wishes: next });
    }

    const name = String(body?.name || "").trim().slice(0, 80);
    const message = String(body?.message || "").trim().slice(0, 500);
    if (!message) return NextResponse.json({ ok: false, err: "empty" }, { status: 400 });
    const { wishes, sha } = await readWishes();
    const entry: Wish = {
      id: randomUUID(),
      name,
      message,
      at: new Date().toISOString(),
    };
    const next = [...wishes, entry];
    await writeWishes(next, sha);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, err: "server" }, { status: 500 });
  }
}
