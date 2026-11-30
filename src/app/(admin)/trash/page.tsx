"use client";

import { useEffect, useState } from "react";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { AdminBreadcrumbs } from "@/components/AdminBreadcrumbs";

interface ArticleRow { id:string; title:string; slug:string; trashed_at:string|null }

/**
 * سلة المحذوفات — Super Admin فقط (الـ API بيرجع 403 لغيره).
 * كلActions هنا نهائية على مستوى الحالة: «استرجاع» بترجع لدraft/published،
 * و«حذف نهائي» بيمسح الصف من الداتابيز بالكامل ومش قابل للتراجع.
 */

export default function TrashPage(){
 const [rows,setRows]=useState<ArticleRow[]>([]);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState<string|null>(null);const [error,setError]=useState<string|null>(null);
 async function load(){setLoading(true);setError(null);try{const r=await fetch("/api/trash",{cache:"no-store"});const b=await r.json();if(!r.ok)throw new Error(b.error||"تعذر تحميل السلة");setRows(b.articles??[])}catch(e){setError(e instanceof Error?e.message:"تعذر تحميل السلة")}finally{setLoading(false)}}
 useEffect(()=>{void load()},[]);
 async function restore(id:string,publish=false){setBusy(id);try{const r=await fetch(`/api/trash/${id}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({publish})});const b=await r.json();if(!r.ok)throw new Error(b.error||"تعذر الاسترجاع");await load()}catch(e){setError(e instanceof Error?e.message:"تعذر الاسترجاع")}finally{setBusy(null)}}
 async function hardDelete(id:string){if(!window.confirm("هل تريد الحذف النهائي؟ لن يمكن الاسترجاع."))return;setBusy(id);try{const r=await fetch(`/api/trash/${id}`,{method:"DELETE"});const b=await r.json();if(!r.ok)throw new Error(b.error||"تعذر الحذف النهائي");await load()}catch(e){setError(e instanceof Error?e.message:"تعذر الحذف النهائي")}finally{setBusy(null)}}
 return <section className="space-y-5"><AdminBreadcrumbs/><div><h1 className="text-2xl font-bold">سلة المحذوفات</h1><p className="mt-1 text-sm text-slate-500">استرجاع المقالات أو حذفها نهائيًا.</p></div>{error&&<p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">{loading?<div className="p-10 text-center"><Loader2 className="mx-auto animate-spin"/></div>:<table className="w-full min-w-[620px] text-right text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">المقال</th><th className="px-4 py-3">وقت النقل للسلة</th><th className="px-4 py-3">إجراء</th></tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-t"><td className="px-4 py-3 font-bold">{row.title}</td><td className="px-4 py-3 text-xs text-slate-500">{row.trashed_at?new Date(row.trashed_at).toLocaleString("ar-EG"):"—"}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-3"><button type="button" onClick={()=>void restore(row.id,false)} disabled={busy!==null} className="flex items-center gap-1 text-emerald-700"><RotateCcw size={15}/>استرجاع مسودة</button><button type="button" onClick={()=>void restore(row.id,true)} disabled={busy!==null} className="flex items-center gap-1 text-sky-700"><RotateCcw size={15}/>استرجاع منشور</button><button type="button" onClick={()=>void hardDelete(row.id)} disabled={busy!==null} className="flex items-center gap-1 text-red-700"><Trash2 size={15}/>حذف نهائي</button></div></td></tr>)}</tbody></table>}</div></section>;
}
