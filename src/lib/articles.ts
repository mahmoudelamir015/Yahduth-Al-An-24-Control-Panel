import { supabaseAdmin } from "./supabase-server";

export type ArticleStatus = "draft" | "review" | "scheduled" | "published" | "archived" | "trash";

export const ARTICLE_STATUSES: { value: ArticleStatus; label: string }[] = [
  { value: "draft", label: "مسودة" },
  { value: "review", label: "مراجعة" },
  { value: "scheduled", label: "مجدول" },
  { value: "published", label: "منشور" },
  { value: "archived", label: "مؤرشف" },
  { value: "trash", label: "محذوف" },
];

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
}

/** عقدة Tiptap/ProseMirror البسيطة (نفس صيغة المحتوى في الموقع). */
export interface ContentNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: ContentNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: ContentNode[];
  cover_image_url: string | null;
  cover_image_alt: string | null;
  /** caption/تعليق على الصورة (migration 0024). */
  image_caption: string | null;
  category_id: string | null;
  status: ArticleStatus;
  published_at: string | null;
  scheduled_at: string | null;
  author_id: string | null;
  is_breaking: boolean;
  is_headline: boolean;
  breaking_expires_at: string | null;
  view_count: number;
  created_at: string;
  updated_at: string;
  categories: { name: string; slug: string } | null;
}

const LIST_FIELDS =
  "id, slug, title, status, is_breaking, published_at, scheduled_at, updated_at, created_at, view_count, author_id, categories(name, slug)";

export async function listCategories(): Promise<CategoryRow[]> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("categories").select("id, name, slug").eq("is_active", true).order("sort_order");
  return (data ?? []) as CategoryRow[];
}

export interface ListArticlesOptions {
  /** يقصر النتائج على مقالات هذا المستخدم (الكاتب). */
  authorId?: string;
}

export async function listArticles({ authorId }: ListArticlesOptions = {}): Promise<ArticleRow[]> {
  const admin = supabaseAdmin();
  let query = admin
    .from("articles")
    .select(LIST_FIELDS)
    .not("status", "in", '(archived,trash)')
    .order("updated_at", { ascending: false })
    .limit(200);
  if (authorId) query = query.eq("author_id", authorId);
  const { data } = await query;
  return (data ?? []) as unknown as ArticleRow[];
}

export async function getArticle(id: string): Promise<ArticleRow | null> {
  const admin = supabaseAdmin();
  const { data } = await admin
    .from("articles")
    .select(`${LIST_FIELDS}, excerpt, content, cover_image_url, cover_image_alt, image_caption, category_id, breaking_expires_at, is_headline`)
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as ArticleRow | null) ?? null;
}

/** استخراج النص العادي من شجرة المحتوى (للـ excerpt التلقائي وبحث الموقع). */
export function plainText(nodes: ContentNode[] | undefined): string {
  if (!nodes) return "";
  return nodes
    .map((node) => {
      if (node.text) return node.text;
      return plainText(node.content);
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * slug صالح لقاعدة البيانات والروابط: الحروف اللاتينية والأرقام والشرطات فقط.
 * (لو العنوان عربي بالكامل ولا يوجد حقل slug واضح، بنولّد "article-<timestamp>".)
 */
export function slugify(input: string): string {
  const latin = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
  return latin || `article-${Date.now().toString(36)}`;
}

/**
 * محتوى Tiptap → صيغة الموقع المبسطة: كل فقرة/عنوان/اقتباس = { type, content: [{ type:"text", text }] }،
 * والقوائم = bulletList/orderedList بقوائم listItem، والصور والفيديو = عقد مستقلة.
 * (هذه هي الصيغة التي يقرأها search_vector و ArticleContent في apps/web.)
 */
export function toSiteContent(nodes: ContentNode[]): ContentNode[] {
  if (!Array.isArray(nodes)) return [];
  const output: ContentNode[] = [];

  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    switch (node.type) {
      case "paragraph":
      case "heading":
      case "blockquote": {
        const children = Array.isArray(node.content) ? node.content : [];
        for (const child of children) {
          if (child.type === "image" || child.type === "video") {
            output.push({ type: child.type, attrs: child.attrs });
          }
        }
        const text = plainText(children.filter((child) => child.type !== "image" && child.type !== "video"));
        if (text) output.push({ type: node.type, attrs: node.attrs, content: [{ type: "text", text }] });
        break;
      }
      case "bulletList":
      case "orderedList": {
        const items: ContentNode[] = (node.content ?? [])
          .map((item) => plainText(item.content))
          .filter((text) => text.length > 0)
          .map((text) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text }] }] }));
        if (items.length > 0) output.push({ type: node.type, content: items });
        break;
      }
      case "image":
      case "video":
        output.push({ type: node.type, attrs: node.attrs });
        break;
      default:
        break;
    }
  }

  return output;
}

/** أكواد أخطاء تفرّق بين "slug مستخدم" وباقي الأخطاء في الواجهة. */
export const SLUG_TAKEN = "slug_taken";
