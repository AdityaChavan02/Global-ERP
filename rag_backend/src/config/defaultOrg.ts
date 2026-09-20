// This deployment is single-tenant. schema.prisma was reworked for
// multi-tenancy (an Organization model, organizationId on ~100 models,
// composite unique keys replacing what used to be plain-unique fields like
// User.email) but no application code was ever updated to match, and no
// migration for it exists (see docs/reference/local-server-setup.md). Every
// organizationId column defaults to this value at the schema level, so
// plain `.create()` calls keep working unchanged; the only places that
// still need a fix are lookups by a field that used to be globally unique
// (User.email, User.employee_id, Department.name/id, etc.) and now must go
// through the compound key instead, e.g.:
//   prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email } } })
export const DEFAULT_ORG_ID = "default-org";
