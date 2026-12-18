"use client";
import {MailDesk} from "@/components/mail-desk";
import { SharedOffice } from "@/components/shared-office";
import { Notifications } from "@/components/notifications";
import { Tasks } from "@/components/tasks";
import { PendingNotes } from "@/components/wo-extra";
export default function Page() {
  return (
    <div className="project-layout">
      <div className="min-w-0 space-y-4">
        <MailDesk/><PendingNotes />
        <SharedOffice />
      </div>
      <aside className="space-y-4 min-w-0">
        <Notifications inline />
        <Tasks mine title="My tasks & reminders" />
      </aside>
    </div>
  );
}
