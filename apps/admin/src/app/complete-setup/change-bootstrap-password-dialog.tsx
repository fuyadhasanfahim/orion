"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "@orion/shared/auth/client";
import { Alert } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { PasswordInput } from "@orion/ui/password-input";

export function ChangeBootstrapPasswordDialog() {
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const currentPassword = String(fields.get("currentPassword") ?? "");
    const newPassword = String(fields.get("newPassword") ?? "");
    const confirmPassword = String(fields.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setError("The new passwords must match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Choose a different password from the temporary password.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const { error: updateError } = await authClient.$fetch("/admin-bootstrap/change-password", {
        method: "POST",
        body: { currentPassword, newPassword, confirmPassword },
      });
      if (updateError?.status === 401) {
        window.location.replace("/sign-in");
        return;
      }
      if (updateError && "code" in updateError && updateError.code === "ADMIN_SETUP_COMPLETE") {
        await authClient.signOut();
      } else if (updateError) {
        setError(updateError.message ?? "Could not change your password.");
        return;
      }
      window.location.replace("/sign-in?setup=complete");
    } catch {
      setError("Could not change your password. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open>
      <DialogContent
        showClose={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Change your temporary password</DialogTitle>
          <DialogDescription>
            Set a new password to finish setting up your Admin account. Use at least 12 characters.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <DialogBody className="space-y-4">
            {error && <Alert variant="destructive">{error}</Alert>}
            <FormField label="Current password" required>
              <PasswordInput name="currentPassword" maxLength={128} required />
            </FormField>
            <FormField label="New password" required>
              <PasswordInput name="newPassword" autoComplete="new-password" minLength={12} maxLength={128} required />
            </FormField>
            <FormField label="Confirm new password" required>
              <PasswordInput name="confirmPassword" autoComplete="new-password" minLength={12} maxLength={128} required />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting} loading={isSubmitting} loadingText="Saving…">
              Save password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
