"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

/**
 * محرر المقال (Tiptap) ثقيل — بيتحمّل في chunk منفصل لما الصفحة تحتاجه فعلاً
 * بدل ما يدخل في الـ bundle الأساسي لصفحة «مقال جديد / تعديل».
 * ssr:false لأن المحرر بيعتمد على DOM، ومفيش فايدة من SSR له.
 */
const ArticleFormClient = dynamic(() => import("@/components/ArticleForm").then((module) => module.ArticleForm), {
  ssr: false,
  loading: () => (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]" aria-busy="true">
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  ),
});

export function ArticleFormLazy(props: ComponentProps<typeof ArticleFormClient>) {
  return <ArticleFormClient {...props} />;
}
