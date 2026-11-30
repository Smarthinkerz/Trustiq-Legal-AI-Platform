// Platform administrators run the operator console (/api/admin) and the shared law library.
// They are named by email in PLATFORM_ADMIN_EMAILS. The email alone is not enough: a client
// portal user never counts, and firms may not invite a listed address, because an invite link
// is handed back to the inviting firm and would let it create an account under that address.

type AdminConfig = { platformAdminEmails: string[] }

export function isPlatformAdminEmail(config: AdminConfig, email: string | null | undefined): boolean {
  return !!email && config.platformAdminEmails.includes(email.trim().toLowerCase())
}

export function isPlatformAdmin(config: AdminConfig, user: { email: string; role: string } | null | undefined): boolean {
  return !!user && user.role !== 'client' && isPlatformAdminEmail(config, user.email)
}
