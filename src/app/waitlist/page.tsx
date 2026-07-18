import type { Metadata } from "next";
import WaitlistLanding from "@/components/WaitlistLanding";

export const metadata: Metadata = {
  title: "Stash — Early Access",
  description: "The reading library your AI assistant can actually use. Join the waitlist.",
};

export default function WaitlistPage() {
  return <WaitlistLanding />;
}
