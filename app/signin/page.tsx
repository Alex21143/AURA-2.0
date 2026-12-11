import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/SignInForm";
import { PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default function SignInPage() {
  return (
    <div className="mx-auto max-w-md pt-6">
      <PageHeader eyebrow="Private library" title="Sign in" description="Your music is private. Enter your AURA passphrase to listen on this device." />
      <SignInForm />
    </div>
  );
}
