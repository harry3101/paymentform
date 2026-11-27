import LegalDocumentView from "@/components/LegalDocumentView";

export const metadata = {
  title: "Privacy Policy — SOC Arena",
  description: "Privacy policy for SOC Arena, presented by Curious Rabit.",
};

export default function PrivacyPage() {
  return <LegalDocumentView docKey="privacy" />;
}
