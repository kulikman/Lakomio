"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button";

const key = "lakomio.seller-school.lesson";

function readBookmark() {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}

export function BookmarkLesson({ slug }: { slug: string }) {
  useEffect(() => {
    try {
      window.localStorage.setItem(key, slug);
    } catch {
      // Lessons remain readable when the browser blocks storage.
    }
  }, [slug]);
  return null;
}

export function OpenLesson({ lessons }: { lessons: { slug: string; title: string }[] }) {
  const slug = useSyncExternalStore(subscribe, readBookmark, () => null);
  const saved = lessons.find((lesson) => lesson.slug === slug);
  const lesson = saved ?? lessons[0];
  if (!lesson) return null;
  return (
    <Link href={`/seller/school/${lesson.slug}`} className={buttonVariants({ size: "lg" })}>
      {saved ? `Продолжить · ${lesson.title}` : "Начать с первого урока"}
    </Link>
  );
}
