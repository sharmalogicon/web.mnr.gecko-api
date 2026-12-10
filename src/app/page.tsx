"use client";

/** `/`: signed in → the landing page, else /login (owner decision 2). */

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { DetailSpinner } from "@/components/ui/LoadingState";
import { LANDING } from "@/lib/auth/next-path";
import { useSession } from "@/lib/auth/session";

export default function RootPage() {
  const router = useRouter();
  const { status } = useSession();
  useEffect(() => {
    router.replace(status === "authenticated" ? LANDING : "/login");
  }, [status, router]);
  return <DetailSpinner />;
}
