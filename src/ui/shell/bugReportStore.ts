import { create } from 'zustand';

interface BugReportState {
  open: boolean;
}

/** Whether the Report a bug dialog is open; `BugReportDialog` (in `App`) renders it. */
export const useBugReport = create<BugReportState>()(() => ({ open: false }));

export function openBugReport(): void {
  useBugReport.setState({ open: true });
}

export function closeBugReport(): void {
  useBugReport.setState({ open: false });
}
