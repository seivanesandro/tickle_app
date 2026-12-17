"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useChatStore } from "@/entities/chat/model/store";
import { useUserStore } from "@/entities/user/model/store";
import { broadcastLogout } from "@/features/auth/useIdleTimeout";
import { createClient } from "@/shared/api/supabaseBrowser";
import { deleteMyAccount } from "./actions";

const CONFIRM_WORD = "DELETE";

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirmação de "Delete my account": o utilizador tem de escrever DELETE. */
export function DeleteAccountDialog({ open, onOpenChange }: DeleteAccountDialogProps) {
  const router = useRouter();
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const canDelete = confirmText.trim().toUpperCase() === CONFIRM_WORD && !isDeleting;

  function handleOpenChange(next: boolean) {
    if (isDeleting) return;
    if (!next) setConfirmText("");
    onOpenChange(next);
  }

  async function handleDelete() {
    if (!canDelete) return;
    setIsDeleting(true);
    const res = await deleteMyAccount();

    if (!res.success) {
      setIsDeleting(false);
      toast.error("Could not delete your account", { description: res.error });
      return;
    }

    // Conta apagada: limpar sessão no browser, estado local e avisar as outras abas
    broadcastLogout();
    try {
      await createClient().auth.signOut({ scope: "local" });
    } catch {
      /* ignorar */
    }
    useChatStore.getState().clearChat();
    useUserStore.getState().clearUser();

    toast.success("Your account was deleted", {
      description: "Your chats, images and data were permanently removed.",
    });
    router.replace("/login");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-destructive">Delete my account</DialogTitle>
          <DialogDescription>
            This permanently deletes your account, all your chats, messages and images. This can&apos;t be
            undone. An active VIP subscription is not refunded.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <label htmlFor="delete-confirm" className="text-sm">
            Type <span className="font-bold">{CONFIRM_WORD}</span> to confirm:
          </label>
          <Input
            id="delete-confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={CONFIRM_WORD}
            autoComplete="off"
            disabled={isDeleting}
          />
        </div>

        <DialogFooter className="gap-2">
          <Button disabled={isDeleting} onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={!canDelete} onClick={handleDelete}>
            {isDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Trash2 className="mr-1.5 h-4 w-4" />
                Delete my account
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
