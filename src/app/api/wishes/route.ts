import { NextResponse } from "next/server";

const TOKEN = process.env.GITHUB_TOKEN || "";
const REPO = process.env.WISHES_REPO || "";
const PATH = process.env.WISHES_PATH || "data/wishes.json";
const API = `https://api.github.com/repos/${REPO}/contents/${PATH}`;
const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: "application/vnd.github+json",
};

type Wish = { name: string; message: string; at: string };

async function readWishes(): Promise<{ wishes: Wish[]; sha?: string }> {
  const res = await fetch(API, { headers: HEADERS, cache: "no-store" });
  if (res.status === 404) return { wishes: [] };
  if (!res.ok) throw new Error("read " + res.status);
  const json = await res.json();
  const text = Buffer.from(json.content || "", "base64").toString("utf8");
  try {
    const parsed = JSON.parse(text || "[]");
    return { wishes: Array.isArray(parsed) ? parsed : [], sha: json.sha };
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
    const name = String(body?.name || "").trim().slice(0, 80);
    const message = String(body?.message || "").trim().slice(0, 500);
    if (!message) return NextResponse.json({ ok: false, err: "empty" }, { status: 400 });
    const { wishes, sha } = await readWishes();
    wishes.push({ name, message, at: new Date().toISOString() });
    await writeWishes(wishes, sha);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, err: "server" }, { status: 500 });
  }
}
