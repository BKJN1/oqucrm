import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Always use these instead of next/link and next/navigation so the locale is kept.
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
