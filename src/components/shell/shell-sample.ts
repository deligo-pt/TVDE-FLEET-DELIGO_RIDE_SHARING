/**
 * Sample values the shell shows until the services exist — the ONLY place they
 * live, so each later phase deletes its part here:
 *   ALERTS       → P18 (notifications service)
 */
export const ALERTS = [
  { id: "sos", values: { driver: "Tiago Ferreira" }, minutesAgo: 3, tone: "bg-danger" },
  { id: "documents", values: { count: 8 }, minutesAgo: 25, tone: "bg-warning" },
  { id: "vehicle", values: { plate: "AX-27-QL" }, minutesAgo: 70, tone: "bg-success" },
  { id: "settlement", values: { period: "10–16 Nov" }, minutesAgo: 180, tone: "bg-info" },
] as const;
