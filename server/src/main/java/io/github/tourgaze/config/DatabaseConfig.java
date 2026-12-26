/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.exception.FlywayValidateException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.github.tourgaze.exception.DatabaseStateException;

/**
 * Runs Flyway, but first makes sure the database is one this build may run on —
 * and when it isn't, stops before anything is written, with a message the user
 * can act on:
 * <ul>
 * <li>a newer TourGaze already migrated it ({@link SchemaVersionGuard});</li>
 * <li>it fell back to an older state since the last start
 * ({@link DatabaseGeneration});</li>
 * <li>its migration history doesn't match this build (Flyway's checksum
 * mismatch).</li>
 * </ul>
 */
@Configuration
public class DatabaseConfig {

	private static final Logger log = LoggerFactory.getLogger(DatabaseConfig.class);

	private static final Pattern MISMATCH = Pattern.compile("checksum mismatch for migration version (\\S+)",
			Pattern.CASE_INSENSITIVE);

	@Bean
	FlywayMigrationStrategy guardedMigration(DatabaseGeneration generation, StartupSnapshot snapshot,
			AppConfig config) {
		BackupHint backups = new BackupHint(StartupSnapshot.backupDir(config), generation.databaseFile());
		return flyway -> migrate(flyway, generation, backups, snapshot);
	}

	static void migrate(Flyway flyway, DatabaseGeneration generation, BackupHint backups, StartupSnapshot snapshot) {
		SchemaVersionGuard.verifyNotNewerThanApp(flyway.info());

		DataSource dataSource = flyway.getConfiguration().getDataSource();
		generation.check(dataSource, backups, snapshot);
		try {
			flyway.migrate();
		} catch (FlywayValidateException e) {
			Matcher m = MISMATCH.matcher(String.valueOf(e.getMessage()));
			if (!m.find())
				throw e;
			log.error("[DB] Flyway validation failed, refusing to start", e);
			throw historyMismatch(m.group(1), backups, snapshot.onRefused(generation.marker()));
		}
		generation.accept();
		generation.advance(dataSource);
	}

	private static DatabaseStateException historyMismatch(String migration, BackupHint backups, Path keptCopy) {
		return new DatabaseStateException("The database does not match this TourGaze version.\n\n"
				+ "Migration " + migration + " is recorded differently in the database than in this version.\n"
				+ "That happens when the database file was set back to an old copy, or when a\n"
				+ "development build used it. Nothing was changed.\n\n"
				+ backups.restoreAdvice()
				+ BackupHint.keptCopyNote(keptCopy));
	}
}
