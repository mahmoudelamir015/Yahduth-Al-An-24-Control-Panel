import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/redirect";

export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/login", requestOrigin(request)), 303);
  response.cookies.set("sb-access-token", "", { maxAge: 0, path: "/" });
  response.cookies.set("sb-refresh-token", "", { maxAge: 0, path: "/" });
  return response;
}
