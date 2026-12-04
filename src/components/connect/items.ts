import { Handshake, MessageSquareText, MessagesSquare, Trophy, Users } from "lucide-react";
import type { FeatureId } from "@/lib/shared-settings";

/** The Connect features, in the order they appear on the Connect page and Home. Colours are brand illustration colours. */
export const CONNECT_ITEMS: { feature: FeatureId; href: string; title: string; text: string; icon: typeof Users; color: string }[] = [
  { feature: "qa", href: "/qa", title: "Live Q&A", text: "Ask the speakers a question and upvote the ones you want answered.", icon: MessageSquareText, color: "#2e4ea2" },
  { feature: "meetups", href: "/meetups", title: "Meetups & icebreakers", text: "Join a coffee or lunch table, or answer the organizers’ icebreaker question.", icon: Users, color: "#ef7424" },
  { feature: "meetings", href: "/meet", title: "Meeting requests", text: "Ask for a meeting about a collaboration, an internship or advice.", icon: Handshake, color: "#2a71ac" },
  { feature: "chat", href: "/chat", title: "Chats", text: "Talk with the people you’re meeting, your meetup group or everyone at a session.", icon: MessagesSquare, color: "#6a4fa3" },
  { feature: "leaderboard", href: "/leaderboard", title: "Energy leaderboard", text: "Earn points for sessions and meeting people, at your own pace.", icon: Trophy, color: "#1f7a4d" },
];
export const CONNECT_FEATURES = CONNECT_ITEMS.map((i) => i.feature);
