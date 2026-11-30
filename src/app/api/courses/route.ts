import { NextRequest, NextResponse } from "next/server";
import { getAllCourseOptions } from "@/lib/isbn";
import { getServerSupabase } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const departmentId = req.nextUrl.searchParams.get("departmentId") ?? "all";
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();

  const supabase = getServerSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("courses")
      .select(
        `
        id, course_code, name, professor, is_general,
        departments ( id, code, name, college )
      `
      )
      .order("name", { ascending: true });

    if (!error && data && data.length > 0) {
      const mapped = data
        .map((row: Record<string, unknown>) => {
          const dept = (row.departments as Record<string, unknown>) ?? {};
          return {
            id: String(row.id),
            collegeId: String(dept.college ?? "general"),
            departmentId: String(dept.code ?? dept.id ?? "ge"),
            departmentName: String(dept.name ?? "通用教材"),
            departmentShort: String(dept.name ?? "通用"),
            courseCode: row.course_code ? String(row.course_code) : undefined,
            courseName: String(row.name),
            professor: row.professor ? String(row.professor) : undefined,
            grade: "大二" as const,
            isGeneral: Boolean(row.is_general),
          };
        })
        .filter((c) => {
          if (departmentId !== "all" && c.departmentId !== departmentId) return false;
          if (q) {
            const hay = `${c.courseName} ${c.courseCode ?? ""} ${c.professor ?? ""} ${c.departmentName}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

      return NextResponse.json({ source: "supabase", courses: mapped });
    }
  }

  const all = getAllCourseOptions().filter((c) => {
    if (departmentId !== "all" && c.departmentId !== departmentId) return false;
    if (q) {
      const hay = `${c.courseName} ${c.courseCode ?? ""} ${c.professor ?? ""} ${c.departmentName} ${c.departmentShort}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({ source: "local_catalog", courses: all });
}
