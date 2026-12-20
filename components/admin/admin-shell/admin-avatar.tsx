"use client";

import ProfileAvatar from "@/components/account/profile-avatar";
import { useProfileIdentity } from "@/components/account/profile-provider";
import Link from "@/components/navigation/navigation-link";
import styles from "@/components/layout/workspace-shell.module.css";

export default function AdminAvatar({ name, href = "/admin/profile", roleLabel = "admin" }: { name: string; href?: string; roleLabel?: string }) {
  const identity = useProfileIdentity();
  const displayName = identity?.name || name;
  return (
    <Link href={href} className={styles.avatar} title={`Edit your ${roleLabel} profile`} aria-label={`Edit ${roleLabel} profile for ${displayName}`}>
      <ProfileAvatar name={displayName} avatarUrl={identity?.avatarUrl ?? null} size={40} />
    </Link>
  );
}
