import { NextResponse } from "next/server";

const URL_BASE = process.env.DATA_SCRIPT_URL || "";
const KEY = process.env.DATA_SCRIPT_KEY || "";
const ADMIN = process.env.WISHES_ADMIN_PASSPHRASE || "";

type Wish = { id: string; name: string; message: string; at: string };

function isAdmin(pass: unknown) {
  return Boolean(ADMIN) && String(pass || "") === ADMIN;
}

async function callScript(payload: Record<string, unknown>) {
  const res = await fetch(URL_BASE, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ site: "data", key: KEY, ...payload }),
    redirect: "follow",
    cache: "no-store",
  });
  const text = await res.text();
  return JSON.parse(text);
}

async function listWishes(): Promise<Wish[]> {
  const res = await fetch(
    `${URL_BASE}?site=data&key=${encodeURIComponent(KEY)}&act=wishes.list`,
    { cache: "no-store", redirect: "follow" }
  );
  const data = await res.json();
  const list = Array.isArray(data?.wishes) ? data.wishes : [];
  return list.map((w: any) => ({
    id: String(w.id || ""),
    name: String(w.name || ""),
    message: String(w.message || ""),
    at: String(w.at || ""),
  }));
}

export async function GET() {
  try {
    return NextResponse.json({ ok: true, wishes: await listWishes() });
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
      const payload: Record<string, unknown> = {
        act: action === "delete" ? "wishes.delete" : "wishes.update",
        id: String(body?.id || ""),
      };
      if (action === "update") {
        payload.name = String(body?.name || "").slice(0, 80);
        payload.message = String(body?.message || "").slice(0, 500);
      }
      const result = await callScript(payload);
      return NextResponse.json(result);
    }

    const name = String(body?.name || "").trim().slice(0, 80);
    const message = String(body?.message || "").trim().slice(0, 500);
    if (!message) return NextResponse.json({ ok: false, err: "empty" }, { status: 400 });
    const result = await callScript({ act: "wishes.add", name, message });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ ok: false, err: "server" }, { status: 500 });
  }
}
