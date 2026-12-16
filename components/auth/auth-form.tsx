"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

interface AuthFormProps {
  readonly next: string;
}

export function AuthForm({ next }: AuthFormProps) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function signIn() {
    start(async () => {
      setError("");

      try {
        const result = await authClient.signIn.social({ provider: "aran-auth", callbackURL: next });

        if (result.error) {
          setError(result.error.message ?? "Sign-in failed.");
        }
      } catch {
        setError("Could not reach the sign-in service. Try again.");
      }
    });
  }

  return (
    <>
      <Button onClick={signIn} disabled={pending}>
        Continue with shared auth
      </Button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
