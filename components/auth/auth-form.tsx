"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";
import { signUpSchema, signInSchema, type SignUpSchema } from "@/lib/validations";

// Sign-in shares the form shape; its hidden name field stays empty and unchecked.
const signInFormSchema = signInSchema.extend({ name: z.string() });

interface AuthFormProps {
  readonly mode: "sign-in" | "sign-up";
  /** Same-site path to open once signed in. */
  readonly next: string;
}

interface AuthFailure {
  readonly code?: string;
  readonly status: number;
  readonly message?: string;
}

function describeFailure(mode: AuthFormProps["mode"], error: AuthFailure): string {
  if (error.status === 429) {
    return "Too many attempts. Wait a minute, then try again.";
  }

  if (error.code?.startsWith("USER_ALREADY_EXISTS")) {
    return "An account with this email already exists. Sign in instead.";
  }

  if (error.code === "INVALID_EMAIL_OR_PASSWORD") {
    return "That email and password do not match an account.";
  }

  return (
    error.message ??
    (mode === "sign-in"
      ? "Could not sign you in. Check your connection and try again."
      : "Could not create the account. Check your connection and try again.")
  );
}

export function AuthForm({ mode, next }: AuthFormProps) {
  const router = useRouter();
  const isSignUp = mode === "sign-up";
  const [failure, setFailure] = useState("");
  const [isPending, startTransition] = useTransition();

  const form = useForm<SignUpSchema>({
    resolver: zodResolver(isSignUp ? signUpSchema : signInFormSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const onSubmit = (values: SignUpSchema) => {
    setFailure("");
    startTransition(async () => {
      const result = isSignUp
        ? await authClient.signUp.email(values)
        : await authClient.signIn.email({ email: values.email, password: values.password });

      if (result.error) {
        setFailure(describeFailure(mode, result.error));

        return;
      }

      router.push(next);
      router.refresh();
    });
  };

  const otherQuery = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;

  return (
    <Form {...form}>
      <form
        // A submit before the page is interactive must never put a password in the address bar.
        method="post"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
        noValidate
        className="flex flex-col gap-5"
      >
        {failure && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive"
          >
            {failure}
          </p>
        )}

        {isSignUp && (
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-medium">Name</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="name" className="h-11 bg-background" />
                </FormControl>
                <FormDescription>Shown on the recipes you share.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="font-medium">Email</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="h-11 bg-background"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="font-medium">Password</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  className="h-11 bg-background"
                />
              </FormControl>
              {isSignUp && <FormDescription>At least 8 characters.</FormDescription>}
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" size="lg" disabled={isPending} className="h-11 text-base">
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {isSignUp ? "Create account" : "Sign in"}
        </Button>

        <p className="text-sm text-muted-foreground">
          {isSignUp ? "Already have an account? " : "New to the kitchen? "}
          <Link
            href={`${isSignUp ? "/sign-in" : "/sign-up"}${otherQuery}`}
            className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 transition-colors hover:text-primary"
          >
            {isSignUp ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </form>
    </Form>
  );
}
