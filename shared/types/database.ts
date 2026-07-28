// The wire contract lives in shared/api: request types derive from the zod
// schemas (z.input — what the client sends), response shapes are interfaces.
// This shim keeps the historical import path working for the whole app.
export type * from "../api/types";
