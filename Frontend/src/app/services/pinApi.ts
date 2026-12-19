import { request } from "./apiClient";
import type { LoginResponse } from "./authApi";

export const pinSignIn = (mobile: string, pin: string) =>
  request<LoginResponse & { ticket?: string }>("/pin/sign-in", { method: "POST", body: JSON.stringify({ mobile, pin }) });
export const pinNew = (ticket: string, pin: string) => request("/pin/new", { method: "POST", body: JSON.stringify({ ticket, pin }) });
export const pinForgot = (mobile: string) => request<{ message: string }>("/pin/forgot", { method: "POST", body: JSON.stringify({ mobile }) });
export const pinForgotReset = (mobile: string, code: string, pin: string) => request("/pin/forgot/reset", { method: "POST", body: JSON.stringify({ mobile, code, pin }) });
export const pinChange = (currentPin: string, pin: string) => request("/pin/change", { method: "POST", body: JSON.stringify({ currentPin, pin }) });

export interface SignInNumber { id: number; name: string; employeeNo: string; mobile: string; pinSet: boolean; startingPin?: string }
export const signInNumbers = () => request<{ logins: SignInNumber[] }>("/pin/numbers");
export const resetPin = (id: number) => request<{ startingPin?: string }>(`/pin/reset/${id}`, { method: "POST" });
