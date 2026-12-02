"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, type ApiEnvelope } from "@/lib/api";

export interface ApiListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function useApiList<T>(path: string, singlePage = false) {
  const [items, setItems] = useState<T[]>([]);
  const [meta, setMeta] = useState<ApiListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const reload = useCallback(async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    const current = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const url = new URL(path, "http://academic-sentinel.local");
      const requestedPage = url.searchParams.get("page");
      const page = requestedPage && /^[1-9]\d*$/.test(requestedPage) && Number.isSafeInteger(Number(requestedPage)) ? Number(requestedPage) : 1;
      const requestedSize = url.searchParams.get("pageSize");
      const pageSize = requestedSize && /^[1-9]\d*$/.test(requestedSize) && Number(requestedSize) <= 100 ? Number(requestedSize) : 100;
      url.searchParams.set("page", String(page));
      url.searchParams.set("pageSize", String(pageSize));
      const requestPath = `${url.pathname}${url.search}`;
      const first = await apiGet<T[] | ApiEnvelope<T[]>>(requestPath);
      const rows = Array.isArray(first.data) ? first.data : first.data.data;
      const responseMeta = first.meta ?? null;
      if (singlePage) {
        if (current === generation.current) {
          setItems(rows);
          setMeta(responseMeta);
        }
        return { ok: true };
      }
      const reportedPages = Array.isArray(first.data) ? 1 : responseMeta?.totalPages ?? 1;
      const pages = Number.isSafeInteger(reportedPages) && reportedPages >= 1 ? reportedPages : 1;
      const all = [...rows];
      for (let nextPage = 2; nextPage <= pages; nextPage += 1) {
        url.searchParams.set("page", String(nextPage));
        const next = await apiGet<T[]>(`${url.pathname}${url.search}`);
        all.push(...next.data);
      }
      if (current === generation.current) {
        setItems(all);
        setMeta(responseMeta ? { ...responseMeta, total: responseMeta.total, totalPages: 1, page: 1, pageSize: all.length || responseMeta.pageSize } : null);
      }
      return { ok: true };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not load records.";
      if (current === generation.current) setError(message);
      return { ok: false, error: message };
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [path, singlePage]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void reload(); }, 0);
    return () => { window.clearTimeout(timer); generation.current += 1; };
  }, [reload]);
  return { items, meta, loading, error, reload };
}
