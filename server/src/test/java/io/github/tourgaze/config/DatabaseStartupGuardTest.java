/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;

import io.github.tourgaze.exception.DatabaseStateException;
import io.github.tourgaze.exception.DatabaseTooNewException;

/**
 * Runs the real migrations on a real H2 file database, the way the app starts:
 * file copied before the open, guard, Flyway, startup backup published. Checks
 * when a start is refused, and what is kept when it is.
 */
class DatabaseStartupGuardTest {

	@TempDir
	Path dir;

	private String url;
	private DataSource dataSource;
	private DatabaseGeneration generation;
	private BackupHint backups;
	private Path backupDir;
	private StartupSnapshot snapshot;

	@BeforeEach
	void setUp() throws Exception {
		Path dbDir = Files.createDirectories(dir.resolve("db"));
		url = "jdbc:h2:file:" + dbDir.resolve("tourgaze").toString().replace('\\', '/') + ";MODE=PostgreSQL";
		JdbcDataSource ds = new JdbcDataSource();
		ds.setURL(url);
		ds.setUser("sa");
		ds.setPassword("");
		dataSource = ds;
		generation = new DatabaseGeneration(url);

		backupDir = Files.createDirectories(dir.resolve("repository/db-backup"));
		Files.writeString(backupDir.resolve("tourgaze-db-daily-2026-11-16_08-08-22.zip"), "x");
		backups = new BackupHint(backupDir, generation.databaseFile());
		snapshot = new StartupSnapshot();
	}

	/**
	 * What a start does: copy the file, let the guard and Flyway open it, publish
	 * the startup backup.
	 */
	private void start() {
		snapshot.take(generation.databaseFile(), backupDir);
		Flyway flyway = Flyway.configure().dataSource(dataSource).locations("classpath:db/migration").load();
		DatabaseConfig.migrate(flyway, generation, backups, snapshot);
		snapshot.publish();
	}

	private List<Path> backupsOf(String type) throws Exception {
		return BackupFiles.newestFirst(backupDir, type);
	}

	private void sql(String statement) throws SQLException {
		try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
			st.execute(statement);
		}
	}

	private long dbGeneration() throws SQLException {
		try (Connection c = dataSource.getConnection()) {
			return DatabaseGeneration.readGeneration(c).orElseThrow();
		}
	}

	@Test
	void everyStartAndSavePointRaisesDatabaseAndMarkerTogether() throws Exception {
		start();
		assertThat(generation.readMarker()).hasValue(1);

		generation.advance(dataSource); // what H2CheckpointService does every few minutes
		start();

		assertThat(dbGeneration()).isEqualTo(3);
		assertThat(generation.readMarker()).hasValue(3);
	}

	@Test
	void startupBackupIsTheFileFromBeforeTheOpen() throws Exception {
		start();
		assertThat(backupsOf(BackupFiles.STARTUP)).isEmpty(); // first start: no file to copy yet

		long sizeBeforeOpen = Files.size(generation.databaseFile());
		start();

		List<Path> startup = backupsOf(BackupFiles.STARTUP);
		assertThat(startup).hasSize(1);
		try (ZipFile zip = new ZipFile(startup.get(0).toFile())) {
			ZipEntry entry = zip.getEntry("tourgaze.mv.db"); // same layout as BACKUP TO
			assertThat(entry).isNotNull();
			assertThat(entry.getSize()).isEqualTo(sizeBeforeOpen);
		}
		// the local copy is gone once it is zipped
		assertThat(StartupSnapshot.copyOf(generation.databaseFile())).doesNotExist();
	}

	@Test
	void databaseThatFellBackIsRefusedUntouched() throws Exception {
		start();
		generation.advance(dataSource);
		sql("update db_generation set generation = 1"); // what H2's fallback to an old state looks like

		assertThatThrownBy(this::start)
				.isInstanceOf(DatabaseStateException.class)
				.hasMessageContaining("older than the last time TourGaze ran")
				.hasMessageContaining("save point 1,")
				.hasMessageContaining("save point 2.")
				.hasMessageContaining("tourgaze-db-daily-2026-11-16_08-08-22.zip")
				.hasMessageContaining("tourgaze.generation");
		assertThat(dbGeneration()).isEqualTo(1);
	}

	@Test
	void shutdownAfterARefusedStartDoesNotDeclareTheOldStateGood() throws Exception {
		start();
		generation.advance(dataSource);
		sql("update db_generation set generation = 1");

		generation = new DatabaseGeneration(url); // a new process
		assertThatThrownBy(this::start).isInstanceOf(DatabaseStateException.class);
		generation.advance(dataSource); // H2CheckpointService#flushOnShutdown while the context is torn down

		assertThat(dbGeneration()).isEqualTo(1);
		assertThat(generation.readMarker()).hasValue(2);
	}

	@Test
	void refusedStartsKeepTheFileAsItWasOnce() throws Exception {
		start();
		start(); // a successful start with a startup backup
		generation.advance(dataSource);
		sql("update db_generation set generation = 1");

		assertThatThrownBy(this::start)
				.isInstanceOf(DatabaseStateException.class)
				.hasMessageContaining("tourgaze-db-incident-")
				// restore advice points at a real backup, never at the incident
				.hasMessageContaining("restore the newest backup:\n  " + backupsOf(BackupFiles.STARTUP).get(0));
		assertThat(backupsOf(BackupFiles.INCIDENT)).hasSize(1);

		// Trying again copies the already rewritten file: it must not replace the
		// evidence or pile up
		assertThatThrownBy(this::start).isInstanceOf(DatabaseStateException.class);
		assertThat(backupsOf(BackupFiles.INCIDENT)).hasSize(1);
		assertThat(backupsOf(BackupFiles.STARTUP)).hasSize(1);
		assertThat(StartupSnapshot.copyOf(generation.databaseFile())).doesNotExist();
	}

	@Test
	void fallbackToBeforeTheGuardExistedIsRefused() throws Exception {
		start();
		sql("drop table db_generation"); // fell back to a state from before V4

		assertThatThrownBy(this::start)
				.isInstanceOf(DatabaseStateException.class)
				.hasMessageContaining("save point 0,");
	}

	@Test
	void deletingTheMarkerAcceptsARestoredBackup() throws Exception {
		start();
		generation.advance(dataSource);
		sql("update db_generation set generation = 1");
		Files.delete(generation.marker());

		assertThatCode(this::start).doesNotThrowAnyException();
		assertThat(generation.readMarker()).hasValue(2);
	}

	@Test
	void changedMigrationHistoryGetsAnActionableMessage() throws Exception {
		start();
		sql("update \"flyway_schema_history\" set \"checksum\" = 1 where \"version\" = '2'");

		assertThatThrownBy(this::start)
				.isInstanceOf(DatabaseStateException.class)
				.hasMessageContaining("does not match this TourGaze version")
				.hasMessageContaining("Migration 2 ")
				.hasMessageContaining("tourgaze-db-incident-");
	}

	@Test
	void databaseOfANewerVersionStillGetsTheDowngradeMessage() throws Exception {
		start();
		sql("""
				insert into "flyway_schema_history" ("installed_rank", "version", "description", "type", "script",
				  "checksum", "installed_by", "execution_time", "success")
				values (999, '999', 'from the future', 'SQL', 'V999__from_the_future.sql', 1, 'sa', 1, true)
				""");

		assertThatThrownBy(this::start).isInstanceOf(DatabaseTooNewException.class);
	}

	@Test
	void startupBackupFollowsTheSettingsAndSurvivesABlankRepositoryDir() {
		start();
		Path copy = StartupSnapshot.copyOf(generation.databaseFile());
		MockEnvironment env = new MockEnvironment().withProperty("spring.datasource.url", url)
				.withProperty("tourgaze.data-dir", dir.toString())
				.withProperty("tourgaze.repository-dir", ""); // → data-dir/repository, as everywhere else

		snapshot.setEnvironment(env.withProperty("app.backup.on-startup", "false"));
		snapshot.postProcessBeanFactory(null);
		assertThat(copy).doesNotExist();

		snapshot.setEnvironment(env.withProperty("app.backup.on-startup", "true"));
		snapshot.postProcessBeanFactory(null);
		assertThat(copy).exists();
		assertThat(snapshot.publish()).hasValueSatisfying(zip -> assertThat(zip).hasParent(backupDir));
	}

	@Test
	void guardIsOffForServerAndInMemoryDatabases() {
		assertThat(DatabaseGeneration.databaseFile("jdbc:h2:mem:test;DB_CLOSE_DELAY=-1")).isNull();
		assertThat(DatabaseGeneration.databaseFile("jdbc:h2:tcp://localhost/~/tourgaze")).isNull();
		assertThat(DatabaseGeneration.databaseFile("jdbc:postgresql://db:5432/tourgaze")).isNull();
		assertThat(DatabaseGeneration.databaseFile("")).isNull();
		assertThat(DatabaseGeneration.databaseFile(null)).isNull();
		assertThat(new DatabaseGeneration("jdbc:h2:mem:x").isEnabled()).isFalse();
	}

	@Test
	void markerSitsNextToTheDatabaseFile() {
		assertThat(generation.databaseFile()).isEqualTo(dir.resolve("db/tourgaze.mv.db"));
		assertThat(generation.marker()).isEqualTo(dir.resolve("db/tourgaze.generation"));
	}
}
