import type { components } from "./schema";

export type NewSessionRequest = components["schemas"]["NewSessionRequest"];
export type SessionDetail = components["schemas"]["SessionDetail"];
export type SessionPage = components["schemas"]["SessionPage"];
export type SessionSummary = components["schemas"]["SessionSummary"];
export type UtteranceOut = components["schemas"]["UtteranceOut"];
export type ReportOut = components["schemas"]["ReportOut"];
export type ReportState = components["schemas"]["ReportState"];
export type FieldValue = components["schemas"]["FieldValue"];
export type ExtractResponse = components["schemas"]["ExtractResponse"];
export type RejectedOut = components["schemas"]["RejectedOut"];
export type RejectReason = components["schemas"]["RejectReason"];
export type ReportPatch = components["schemas"]["ReportPatch"];
export type ReportChange = ReportPatch["changes"][number];
export type InclusionRequest = components["schemas"]["InclusionRequest"];
export type FinalizeRequest = components["schemas"]["FinalizeRequest"];
export type FinalizeResponse = components["schemas"]["FinalizeResponse"];
export type ExportOut = components["schemas"]["ExportOut"];
