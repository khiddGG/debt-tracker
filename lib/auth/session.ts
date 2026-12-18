import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export const getAuthUser = cache(async () => {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
});

export const requireOwner = cache(async () => {
  const { supabase, user } = await getAuthUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, is_owner")
    .eq("id", user.id)
    .single();
  if (!profile || !profile.is_owner) {
    redirect("/login");
  }
  return { supabase, user, profile };
});
