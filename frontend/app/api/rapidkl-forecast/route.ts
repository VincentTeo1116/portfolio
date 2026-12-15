import { NextResponse } from "next/server";
import { getRapidKlForecast } from "@/lib/rapidkl-forecast";

// No extra Cache-Control header on purpose: a second cache layer made new forecasts take over an hour to appear.
export const revalidate = 900;

export async function GET() {
  return NextResponse.json(await getRapidKlForecast());
}
