"use client";
import { usePathname } from "next/navigation";
import ChatWidget from "./ChatWidget";

/** The help chatbot lives on the public pages only (before login). The signed-in app does not show it. */
const PUBLIC_PATHS = new Set(["/", "/login"]);

export default function ChatGate() {
  const path = usePathname();
  return PUBLIC_PATHS.has(path.replace(/\/$/, "") || "/") ? <ChatWidget /> : null;
}
