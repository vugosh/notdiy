import { NextResponse } from "next/server";
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Wallet top-ups are retired. Offers are free; only the selected handyman pays a $10 booking fee.",
    },
    { status: 410 },
  );
}
