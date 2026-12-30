export class AppError extends Error { constructor(public code: string, message: string) { super(message); } }
export const unauthenticated = () => new AppError("UNAUTHENTICATED", "You must be signed in.");
export const forbidden = () => new AppError("FORBIDDEN", "You do not have permission to do this.");
