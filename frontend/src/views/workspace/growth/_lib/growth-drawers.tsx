import { Suspense, lazy } from "react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { ResolveTicketTarget } from "../_components/ticket-resolve-dialog.tsx";

const Contact360Drawer = lazy(() => import("../_components/contact-360-drawer.tsx"));
const Company360Drawer = lazy(() => import("../_components/company-360-drawer.tsx"));
const TicketDetailDrawer = lazy(() => import("../_components/ticket-detail-drawer.tsx"));
const TicketResolveDialog = lazy(() => import("../_components/ticket-resolve-dialog.tsx"));

export function GrowthEntityDrawers({
  wsId,
  contact360State,
  onSelectContact360Id,
  company360Id,
  onCloseCompany360,
  activeTicketId,
  onOpenTicket,
  onCloseTicket,
  resolveTicketTarget,
  onRequestResolveTicket,
  onCloseResolveTicket,
  onOpenChat,
  onOpenContact360,
  onOpenCompany360,
  onViewInPipeline,
  onScheduleFromContact,
  onAskCopilot,
}: {
  wsId: Id<"workspaces">;
  contact360State: {
    id: Id<"crmContacts">;
    orderedIds?: Id<"crmContacts">[];
  } | null;
  onSelectContact360Id: (nextId: Id<"crmContacts"> | null) => void;
  company360Id: Id<"crmCompanies"> | null;
  onCloseCompany360: () => void;
  activeTicketId: Id<"crmTickets"> | null;
  onOpenTicket: (ticketId: Id<"crmTickets">) => void;
  onCloseTicket: () => void;
  resolveTicketTarget: ResolveTicketTarget | null;
  onRequestResolveTicket: (target: ResolveTicketTarget) => void;
  onCloseResolveTicket: () => void;
  onOpenChat: (contactId: Id<"crmContacts">) => void;
  onOpenContact360: (
    contactId: Id<"crmContacts">,
    orderedIds?: Id<"crmContacts">[],
  ) => void;
  onOpenCompany360: (companyId: Id<"crmCompanies">) => void;
  onViewInPipeline: (contactId: Id<"crmContacts">) => void;
  onScheduleFromContact: (contact: {
    contactId: Id<"crmContacts">;
    name: string;
    phone?: string;
    email?: string;
  }) => void;
  onAskCopilot: (prompt: string) => void;
}) {
  return (
    <Suspense fallback={null}>
      {contact360State && (
        <Contact360Drawer
          workspaceId={wsId}
          contactId={contact360State.id}
          orderedContactIds={contact360State.orderedIds}
          onSelectContactId={onSelectContact360Id}
          onOpenInInbox={onOpenChat}
          onViewInPipeline={onViewInPipeline}
          onScheduleBooking={onScheduleFromContact}
          onOpenTicket={onOpenTicket}
          onOpenCompany360={onOpenCompany360}
          onAskCopilot={onAskCopilot}
        />
      )}
      {company360Id && (
        <Company360Drawer
          workspaceId={wsId}
          companyId={company360Id}
          onClose={onCloseCompany360}
          onOpenContact360={onOpenContact360}
          onOpenChat={onOpenChat}
          onAskCopilot={onAskCopilot}
        />
      )}
      {activeTicketId && (
        <TicketDetailDrawer
          workspaceId={wsId}
          ticketId={activeTicketId}
          onClose={onCloseTicket}
          onOpenChat={onOpenChat}
          onOpenContact360={(id) => onOpenContact360(id)}
          onAskCopilot={onAskCopilot}
          onRequestResolve={onRequestResolveTicket}
        />
      )}
      {resolveTicketTarget && (
        <TicketResolveDialog
          workspaceId={wsId}
          target={resolveTicketTarget}
          onClose={onCloseResolveTicket}
        />
      )}
    </Suspense>
  );
}
