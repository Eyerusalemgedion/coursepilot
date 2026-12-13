import { redirect } from "next/navigation";

// "History" lives inside the Journal (owner's decision, LEARNING_HISTORY.md §7).
export default function HistoryPage() {
  redirect("/journal");
}
