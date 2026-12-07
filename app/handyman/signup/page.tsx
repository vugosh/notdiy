import { redirect } from "next/navigation";

export default function Page() {
  redirect("/handyman?view=signup#account");
}
