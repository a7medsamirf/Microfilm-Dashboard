import { NextResponse } from "next/server";
import { originOf, SESSION_COOKIE } from "@/lib/google-auth";

export async function POST(req: Request) {
  const res = NextResponse.redirect(`${originOf(req)}/studio`, 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
