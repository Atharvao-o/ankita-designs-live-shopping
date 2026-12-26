import type { Metadata } from "next";
import { VendorQuickSetup } from "@/components/vendor/vendor-quick-setup";

// The address is a private sign-in link, so keep it out of search results and away from other sites.
export const metadata: Metadata = { title: "Set up your stall | Ankita Designs", robots: { index: false }, referrer: "no-referrer" };

export default function JoinPage({ params }: { params: { token: string } }) {
  return <VendorQuickSetup token={params.token} />;
}
