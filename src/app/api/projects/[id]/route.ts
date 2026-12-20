import { NextRequest, NextResponse } from "next/server";
import { getProject, saveProject } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  return NextResponse.json({ project });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  const updates = await req.json();
  const next = await saveProject({
    ...project,
    ...updates,
    id: project.id,
    ownerUid: project.ownerUid,
  });
  return NextResponse.json({ project: next });
}
