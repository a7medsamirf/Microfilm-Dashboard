"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { buildArchiveIndex, findCover, type Archive, type ArchiveHit } from "@/lib/archive";

/**
 * His uploads, fetched once per page, plus the matcher every badge uses.
 *
 * `unknown` is the important flag: when the archive could not be read, badges must say
 * "unknown" instead of "new", because a false "new" would send him to re-cover a film
 * he already made.
 */
export function useArchive() {
  const [archive, setArchive] = useState<Archive | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/archive", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json: Archive) => {
        if (alive) setArchive(json);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const index = useMemo(() => (archive ? buildArchiveIndex(archive.videos) : null), [archive]);

  const cover = useCallback(
    (title: string, tags?: string[]): ArchiveHit | null => (index ? findCover(index, title, tags ?? []) : null),
    [index],
  );

  return {
    archive,
    index,
    cover,
    loading: !archive && !failed,
    unknown: failed || (archive ? !archive.ok : false),
  };
}
