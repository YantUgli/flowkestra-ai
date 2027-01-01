import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import CreateTicketDialog from "../create-ticket-dialog.tsx";
import { ForwardMessageDialog, QuickRepliesDialog } from "../inbox-overlays.tsx";
import TagManagerDialog from "../tag-manager-dialog.tsx";
import type { InboxConversationItem, InboxTicketDraft } from "./inbox-helpers.ts";

export function InboxDialogs({
  workspaceId,
  conversations,
  quickRepliesOpen,
  onCloseQuickReplies,
  bulkDeleteDialogOpen,
  onBulkDeleteDialogOpenChange,
  selectedBulkIdsCount,
  onConfirmBulkDelete,
  forwardMsgId,
  onCloseForwardMessage,
  deleteDialogOpen,
  onDeleteDialogOpenChange,
  onConfirmDeleteThread,
  ticketDraft,
  onCloseTicketDraft,
  onTicketCreated,
  tagToDelete,
  onCloseTagToDelete,
  onConfirmRemoveTag,
  tagManagerOpen,
  onTagManagerOpenChange,
}: {
  workspaceId: Id<"workspaces">;
  conversations: InboxConversationItem[] | undefined;
  quickRepliesOpen: boolean;
  onCloseQuickReplies: () => void;
  bulkDeleteDialogOpen: boolean;
  onBulkDeleteDialogOpenChange: (open: boolean) => void;
  selectedBulkIdsCount: number;
  onConfirmBulkDelete: () => Promise<void>;
  forwardMsgId: Id<"crmMessages"> | null;
  onCloseForwardMessage: () => void;
  deleteDialogOpen: boolean;
  onDeleteDialogOpenChange: (open: boolean) => void;
  onConfirmDeleteThread: () => Promise<void>;
  ticketDraft: InboxTicketDraft | null;
  onCloseTicketDraft: () => void;
  onTicketCreated?: (ticketId: Id<"crmTickets">) => void;
  tagToDelete: string | null;
  onCloseTagToDelete: () => void;
  onConfirmRemoveTag: (tag: string) => Promise<void>;
  tagManagerOpen: boolean;
  onTagManagerOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <QuickRepliesDialog
        workspaceId={workspaceId}
        open={quickRepliesOpen}
        onClose={onCloseQuickReplies}
      />

      <ConfirmDeleteDialog
        open={bulkDeleteDialogOpen}
        onOpenChange={onBulkDeleteDialogOpenChange}
        title={`Delete ${selectedBulkIdsCount} selected chat threads?`}
        description="This deletes the selected chat threads and their messages from Inbox while keeping the contacts in CRM Contacts & Pipeline."
        confirmLabel={`Delete ${selectedBulkIdsCount}`}
        onConfirm={onConfirmBulkDelete}
      />

      <ForwardMessageDialog
        workspaceId={workspaceId}
        sourceMessageId={forwardMsgId}
        conversations={(conversations ?? []).map((c) => ({
          _id: c._id,
          externalJid: c.externalJid,
          contact: c.contact ? { name: c.contact.name } : null,
        }))}
        onClose={onCloseForwardMessage}
      />

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={onDeleteDialogOpenChange}
        title="Delete chat thread?"
        description="This deletes the chat thread and its messages from Inbox while keeping the contact in CRM Contacts & Pipeline."
        confirmLabel="Delete"
        onConfirm={onConfirmDeleteThread}
      />

      <CreateTicketDialog
        workspaceId={workspaceId}
        open={Boolean(ticketDraft)}
        onOpenChange={(o) => !o && onCloseTicketDraft()}
        defaultContactId={ticketDraft?.contactId}
        defaultConversationId={ticketDraft?.conversationId}
        defaultTitle={ticketDraft?.title}
        defaultDescription={ticketDraft?.description}
        defaultSource="whatsapp"
        lockContact={Boolean(ticketDraft?.contactId)}
        onCreated={(id) => onTicketCreated?.(id)}
      />

      <ConfirmDeleteDialog
        open={tagToDelete !== null}
        onOpenChange={(open) => {
          if (!open) onCloseTagToDelete();
        }}
        title={tagToDelete ? `Remove tag "${tagToDelete}"?` : "Remove tag?"}
        description="This removes the tag from this contact."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!tagToDelete) return;
          const target = tagToDelete;
          onCloseTagToDelete();
          await onConfirmRemoveTag(target);
        }}
      />

      <TagManagerDialog
        workspaceId={workspaceId}
        open={tagManagerOpen}
        onOpenChange={onTagManagerOpenChange}
      />
    </>
  );
}
