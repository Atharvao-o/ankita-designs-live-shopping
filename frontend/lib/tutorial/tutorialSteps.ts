import type { TutorialRole } from "@/lib/types";
import type { TutorialStep } from "@/lib/tutorial/types";

const preAuthLoginSteps: TutorialStep[] = [
  {
    id: "login-email",
    role: "preAuth",
    title: "Enter your email or phone",
    description: "Use what you signed up with. Vendors we added can use their phone number.",
    targetId: "auth-email-input",
    action: "input"
  },
  {
    id: "login-password",
    role: "preAuth",
    title: "Enter your password",
    description: "Use the password you chose when you signed up.",
    targetId: "auth-password-input",
    action: "input"
  },
  {
    id: "login-submit",
    role: "preAuth",
    title: "Continue securely",
    description: "Select Log in to go to your account.",
    targetId: "auth-submit-button",
    action: "click"
  }
];

const preAuthRegisterSteps: TutorialStep[] = [
  {
    id: "register-role",
    role: "preAuth",
    title: "Confirm account type",
    description: "Choose Shop to buy, or Sell to open a stall.",
    targetId: "auth-role-selector",
    action: "input"
  },
  {
    id: "register-name",
    role: "preAuth",
    title: "Add your name",
    description: "This name appears on your profile and orders.",
    targetId: "auth-name-input",
    action: "input"
  },
  {
    id: "register-email",
    role: "preAuth",
    title: "Add contact details",
    description: "We use this for order updates.",
    targetId: "auth-email-input",
    action: "input"
  },
  {
    id: "register-password",
    role: "preAuth",
    title: "Set a secure password",
    description: "Use at least 8 characters.",
    targetId: "auth-password-input",
    action: "input"
  },
  {
    id: "register-confirm",
    role: "preAuth",
    title: "Confirm password",
    description: "Type the same password again.",
    targetId: "auth-confirm-password-input",
    action: "input"
  },
  {
    id: "register-submit",
    role: "preAuth",
    title: "Create account",
    description: "You will be taken to your account next.",
    targetId: "auth-submit-button",
    action: "click"
  }
];

const userSteps: TutorialStep[] = [
  { id: "user-live-video", role: "user", title: "Watch the vendor", description: "The vendor shows products here while they are live.", targetId: "live-video" },
  { id: "user-live-chat", role: "user", title: "Ask questions", description: "Use the chat to ask about sizes, colours or price.", targetId: "live-chat" }
];

const vendorSteps: TutorialStep[] = [
  { id: "vendor-status", role: "vendor", title: "Your shop at a glance", description: "Paid sales, orders, products and how many people are watching you now.", targetId: "vendor-approval-status" },
  { id: "vendor-products", role: "vendor", title: "Add products", description: "Upload products that can later be pinned and sold in live rooms.", targetId: "vendor-add-product" },
  { id: "vendor-live", role: "vendor", title: "Go live", description: "Start your live session when your stall and products are ready.", targetId: "vendor-go-live" },
  { id: "vendor-camera", role: "vendor", title: "Camera setup", description: "Check your camera and microphone here before you start.", targetId: "vendor-camera-preview" },
  { id: "vendor-pin", role: "vendor", title: "Highlight products", description: "Pin products during the live session so visitors know what to buy.", targetId: "vendor-pin-product" },
  { id: "vendor-chat", role: "vendor", title: "Reply to chat", description: "Answer shoppers' questions while you are live.", targetId: "vendor-live-chat" },
  { id: "vendor-orders", role: "vendor", title: "Track orders", description: "See new orders and mark them as shipped.", targetId: "vendor-orders" }
];

const adminSteps: TutorialStep[] = [
  { id: "admin-create", role: "admin", title: "Create exhibitions", description: "Set the dates and number of stalls for a new exhibition.", targetId: "admin-create-exhibition" },
  { id: "admin-requests", role: "admin", title: "Review vendors", description: "Approve or reject vendor accounts and exhibition participation requests.", targetId: "admin-vendor-requests" },
  { id: "admin-orders", role: "admin", title: "Orders", description: "Review orders and payments.", targetId: "admin-orders" },
  { id: "admin-analytics", role: "admin", title: "Analytics", description: "See visitors, live sessions, orders and revenue.", targetId: "admin-analytics" }
];

export function getTutorialSteps(role: TutorialRole, pathname: string): TutorialStep[] {
  if (role === "preAuth") {
    if (pathname.startsWith("/register")) return preAuthRegisterSteps;
    if (pathname.startsWith("/login")) return preAuthLoginSteps;
    return [];
  }
  if (role === "vendor") {
    if (pathname.startsWith("/vendor/products")) return vendorSteps.slice(1, 2);
    if (pathname.startsWith("/vendor/live")) return vendorSteps.slice(2, 6);
    if (pathname.startsWith("/vendor/orders")) return vendorSteps.slice(6);
    return vendorSteps.slice(0, 3);
  }
  if (role === "admin") return pathname === "/admin" ? adminSteps : [];
  return pathname.startsWith("/live/") ? userSteps : [];
}
