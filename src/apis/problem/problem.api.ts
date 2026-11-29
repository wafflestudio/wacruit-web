import {
  Problem,
  ProblemSubmissionRequest,
  ProblemSubmissionRequestV2,
  ProblemSubmissionResult,
  ProblemSubmissionResultV2,
} from "./problem.types";
import { getRequest, postRequest, sseRequest } from "../utility";

export const getProblemById = (problem_id: number) =>
  getRequest<Problem>(`/v1/problems/${problem_id}`);

export const postProblemSubmission = (
  problemSubmission: ProblemSubmissionRequest,
) =>
  sseRequest<
    | { type: "skip"; data: { items: [] } }
    | { type: "message"; data: { items: ProblemSubmissionResult[] } }
    | { type: "error"; data: { detail: string } }
  >("/v1/problems/submission", problemSubmission, {}, true);

export const postProblemSubmissionV2 = (
  problemSubmission: ProblemSubmissionRequestV2,
) =>
  postRequest<{ message: string }>(
    "/v2/problems/submission",
    problemSubmission,
    {},
    true,
  );

export const getProblemSubmissionV2 = (
  problem_id: number,
  signal?: AbortSignal,
) =>
  sseRequest<
    | { type: "skip"; data: { items: [] } }
    | { type: "message"; data: { items: ProblemSubmissionResultV2[] } }
    | {
        type: "error";
        data: { code?: "JUDGE_UNAVAILABLE"; detail: string };
      }
    | { type: "unknown"; data: unknown }
  >(`/v2/problems/${problem_id}/submission`, {}, {}, true, "GET", signal);
