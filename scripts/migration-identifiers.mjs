// Historical SQL used the display name in unquoted routine names. Keep the
// migration files intact and use the same identifiers as the published apps.
export function normalizeMigrationIdentifiers(sql) {
	return sql.replace(/\bOsmora-Mails_(?=\w+\s*\()/g, "osmoramails_");
}
