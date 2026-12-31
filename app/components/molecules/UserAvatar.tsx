"use client";

import { Icon } from "../atoms/Icon";
import { avatarInitials } from "@/utils/text";

type UserAvatarProps = {
  name?: string | null;
  /** Size, shape and colours of the circle (each caller keeps its own look). */
  className?: string;
  iconClassName?: string;
};

/**
 * One avatar for a signed-in user everywhere (header, bottom nav, profile):
 * name initials, or a neutral person icon when there is no real name
 * (UX audit M10). Rule lives in utils/text.ts `avatarInitials`.
 */
export default function UserAvatar({ name, className = "", iconClassName = "w-1/2 h-1/2" }: UserAvatarProps) {
  const initials = avatarInitials(name);
  return (
    <span className={`flex items-center justify-center leading-none ${className}`} data-testid="user-avatar" aria-hidden="true">
      {initials || <Icon name="user" className={iconClassName} />}
    </span>
  );
}
