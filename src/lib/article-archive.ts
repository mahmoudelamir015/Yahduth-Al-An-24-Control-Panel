import { supabaseAdmin } from "./supabase-server";

export type ArticleArchiveReason = "manual" | "category_deleted" | null;

export async function listArchivedArticles(authorId?: string) {
  const admin = supabaseAdmin();
  let query = admin
    .from("articles")
    .select("id,slug,title,excerpt,category_id,status,archive_reason,updated_at,created_at,author_id,trashed_at,trashed_by,categories(name,slug)")
    .eq("status", "archived")
    .order("updated_at", { ascending: false })
    .limit(500);

  if (authorId) query = query.eq("author_id", authorId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listTrashArticles() {
  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from("articles")
    .select("id,slug,title,category_id,status,archive_reason,trashed_by,trashed_at,author_id,updated_at,categories(name,slug)")
    .eq("status", "trash")
    .order("trashed_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return data ?? [];
}
