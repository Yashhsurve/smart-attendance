import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { departmentSchema } from "@/lib/validators/phase1";

export async function GET() {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departments")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ departments: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiUser({ roles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = departmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid department." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departments")
    .insert(parsed.data)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ department: data }, { status: 201 });
}
