import sanitizeHtml from "sanitize-html";

export function sanitizeHtmlContent(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ["p","br","strong","b","em","i","u","s","blockquote","h2","h3","h4","ul","ol","li","a","img","video","figure","figcaption"],
    allowedAttributes: {
      "*": ["dir","class","title"],
      a: ["href","name","target","rel"],
      img: ["src","alt","width","height","loading"],
      video: ["src","controls","poster","preload"],
    },
    allowedSchemes: ["http","https","mailto"],
    allowedSchemesByTag: { img: ["http","https"], video: ["http","https"] },
    enforceHtmlBoundary: true,
  });
}

export function sanitizeArticleContent(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const visit = (node: Record<string, unknown>): Record<string, unknown> => {
    const result = { ...node };
    if (typeof result.text === "string") {
      result.text = sanitizeHtml(result.text, { allowedTags: [], allowedAttributes: {} });
    }
    if (typeof result.attrs === "object" && result.attrs) {
      const attrs = { ...(result.attrs as Record<string, unknown>) };
      for (const key of ["href", "src", "url"]) {
        if (typeof attrs[key] === "string") {
          attrs[key] = sanitizeHtml(attrs[key] as string, { allowedTags: [], allowedAttributes: {} });
        }
      }
      result.attrs = attrs;
    }
    if (Array.isArray(result.content)) {
      result.content = result.content.map((child) => visit(child as Record<string, unknown>));
    }
    return result;
  };
  return visit(value as Record<string, unknown>);
}
