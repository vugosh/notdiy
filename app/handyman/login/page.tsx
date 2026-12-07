import { redirect } from "next/navigation";

export default function Page() {
  redirect("/handyman?view=login#account");
}
