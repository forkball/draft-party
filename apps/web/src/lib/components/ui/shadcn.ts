export { cn } from "cn";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches any prop type, as shadcn-svelte generates it
export type WithoutChild<T> = T extends { child?: any } ? Omit<T, "child"> : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches any prop type, as shadcn-svelte generates it
type WithoutChildren<T> = T extends { children?: any } ? Omit<T, "children"> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
