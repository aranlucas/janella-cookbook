"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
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
import { useSignOut } from "@/hooks/use-account";
import { authClient } from "@/lib/auth-client";
import {
  changePasswordSchema,
  profileSchema,
  type ChangePasswordSchema,
  type ProfileSchema,
} from "@/lib/validations";

interface AccountSettingsProps {
  readonly name: string;
  readonly email: string;
}

interface FormFailureProps {
  readonly message: string;
}

function FormFailure({ message }: FormFailureProps) {
  if (!message) {
    return null;
  }

  return (
    <p
      role="alert"
      className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive"
    >
      {message}
    </p>
  );
}

function ProfileForm({ name, email }: AccountSettingsProps) {
  const router = useRouter();
  const [failure, setFailure] = useState("");
  const [isPending, startTransition] = useTransition();

  const form = useForm<ProfileSchema>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name },
  });

  const onSubmit = (values: ProfileSchema) => {
    setFailure("");
    startTransition(async () => {
      const result = await authClient.updateUser({ name: values.name });

      if (result.error) {
        setFailure(result.error.message ?? "Could not save your name. Try again.");

        return;
      }

      form.reset(values);
      toast.success("Name saved");
      router.refresh();
    });
  };

  return (
    <Form {...form}>
      <form
        // A submit before the page is interactive must never put a password in the address bar.
        method="post"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
        noValidate
        className="flex flex-col gap-5"
      >
        <FormFailure message={failure} />
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="font-medium">Name</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="name" className="h-11 bg-background" />
              </FormControl>
              <FormDescription>Shown on every recipe you share.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid gap-2">
          <span className="font-medium">Email</span>
          <p className="text-muted-foreground">{email}</p>
          <p className="text-sm text-muted-foreground">
            Used to sign in. Other cooks never see it.
          </p>
        </div>
        <Button
          type="submit"
          size="lg"
          disabled={isPending || !form.formState.isDirty}
          className="self-start px-5"
        >
          Save name
        </Button>
      </form>
    </Form>
  );
}

function PasswordForm() {
  const [failure, setFailure] = useState("");
  const [isPending, startTransition] = useTransition();

  const form = useForm<ChangePasswordSchema>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });

  const onSubmit = (values: ChangePasswordSchema) => {
    setFailure("");
    startTransition(async () => {
      const result = await authClient.changePassword({ ...values, revokeOtherSessions: true });

      if (result.error) {
        setFailure(
          result.error.code === "INVALID_PASSWORD"
            ? "Your current password is not correct."
            : (result.error.message ?? "Could not change your password. Try again."),
        );

        return;
      }

      form.reset();
      toast.success("Password changed. Other devices were signed out.");
    });
  };

  return (
    <Form {...form}>
      <form
        // A submit before the page is interactive must never put a password in the address bar.
        method="post"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
        noValidate
        className="flex flex-col gap-5"
      >
        <FormFailure message={failure} />
        <FormField
          control={form.control}
          name="currentPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="font-medium">Current password</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="password"
                  autoComplete="current-password"
                  className="h-11 bg-background"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="newPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="font-medium">New password</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="password"
                  autoComplete="new-password"
                  className="h-11 bg-background"
                />
              </FormControl>
              <FormDescription>At least 8 characters.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" size="lg" disabled={isPending} className="self-start px-5">
          Change password
        </Button>
      </form>
    </Form>
  );
}

export function AccountSettings({ name, email }: AccountSettingsProps) {
  const signOut = useSignOut("/");

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="account-profile">
        <h2 id="account-profile" className="mbe-4 font-display text-2xl font-semibold sm:text-3xl">
          Profile
        </h2>
        <ProfileForm name={name} email={email} />
      </section>

      <section aria-labelledby="account-password" className="border-bs border-border/70 pbs-8">
        <h2 id="account-password" className="mbe-4 font-display text-2xl font-semibold sm:text-3xl">
          Password
        </h2>
        <PasswordForm />
      </section>

      <section aria-labelledby="account-session" className="border-bs border-border/70 pbs-8">
        <h2 id="account-session" className="mbe-2 font-display text-2xl font-semibold sm:text-3xl">
          Sign out
        </h2>
        <p className="mbe-4 text-muted-foreground">
          Signs you out on this device. Your recipes and favorites stay with your account.
        </p>
        <Button variant="outline" size="lg" className="px-5" onClick={signOut}>
          Sign out
        </Button>
      </section>
    </div>
  );
}
