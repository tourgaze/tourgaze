/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.OptionalLong;

import javax.sql.DataSource;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import io.github.tourgaze.exception.DatabaseStateException;

/**
 * Notices when the H2 database went back in time. (matros DatabaseGeneration
 * pattern — it happened there twice.)
 *
 * <p>
 * H2 recovers from an unclean shutdown by opening the newest state it can read
 * completely. If the newest chunks of the file are damaged, that can be a state
 * months old, and H2 says nothing: the app starts on old data, and its next
 * backups push out the good ones.
 *
 * <p>
 * So the database counts its save points: table {@code db_generation}, raised
 * at every start, every few minutes and on a clean shutdown. After each raise
 * the new value is fsynced and then copied into a small file next to the
 * database ({@code tourgaze.generation}). At start the database must be at
 * least
 * at the value in that file; since the file is written only after the database
 * has the value on disk, a database behind it has lost data.
 *
 * <p>
 * Only for an embedded H2 file database: PostgreSQL does its own crash
 * recovery, and an in-memory database has nothing to lose.
 */
@Component
public class DatabaseGeneration {

	private static final Logger log = LoggerFactory.getLogger(DatabaseGeneration.class);

	private static final String DB_SUFFIX = ".mv.db";
	private static final String MARKER_SUFFIX = ".generation";

	private final Path databaseFile;
	private final Path marker;

	/**
	 * Set once this start's database passed the check; before that nothing may
	 * raise the marker.
	 */
	private volatile boolean accepted;

	public DatabaseGeneration(@Value("${spring.datasource.url:}") String jdbcUrl) {
		this.databaseFile = databaseFile(jdbcUrl);
		this.marker = databaseFile == null ? null : markerFor(databaseFile);
	}

	/**
	 * {@code jdbc:h2:file:D:/x/db/tourgaze;MODE=…} →
	 * {@code D:/x/db/tourgaze.mv.db};
	 * null when the URL is not an embedded file database.
	 */
	static Path databaseFile(String jdbcUrl) {
		if (jdbcUrl == null || !jdbcUrl.regionMatches(true, 0, "jdbc:h2:", 0, 8))
			return null;
		String location = jdbcUrl.substring(8);
		int options = location.indexOf(';');
		if (options >= 0)
			location = location.substring(0, options);
		String lower = location.toLowerCase(Locale.ROOT);
		if (location.isBlank() || lower.startsWith("mem:") || lower.startsWith("tcp:") || lower.startsWith("ssl:")
				|| lower.startsWith("zip:"))
			return null;
		if (lower.startsWith("file:"))
			location = location.substring(5);
		if (location.startsWith("~"))
			location = System.getProperty("user.home") + location.substring(1);
		return Path.of(location + DB_SUFFIX).toAbsolutePath().normalize();
	}

	static Path markerFor(Path databaseFile) {
		String name = databaseFile.getFileName().toString();
		return databaseFile.resolveSibling(name.substring(0, name.length() - DB_SUFFIX.length()) + MARKER_SUFFIX);
	}

	public boolean isEnabled() {
		return marker != null;
	}

	Path marker() {
		return marker;
	}

	Path databaseFile() {
		return databaseFile;
	}

	/**
	 * Refuses a database that is behind the marker file. Runs before Flyway
	 * migrates, so the table may not exist yet (an older database, or one that fell
	 * back to before the table was created): that counts as save point 0.
	 */
	void check(DataSource dataSource, BackupHint backups, StartupSnapshot snapshot) {
		if (!isEnabled())
			return;
		OptionalLong expected = readMarker();
		if (expected.isEmpty())
			return; // first start with the guard, or a restore the user confirmed by deleting the
					// file
		long current;
		try (Connection c = dataSource.getConnection()) {
			current = readGeneration(c).orElse(0);
		} catch (SQLException e) {
			// Not ours to diagnose: Flyway uses the database next and reports what is wrong
			// with it.
			log.warn("[DB] Could not read the save point: {}", e.getMessage());
			return;
		}
		if (current < expected.getAsLong()) {
			log.error("[DB] Database is at save point {} but {} says {}: it fell back to an older state. "
					+ "Refusing to start.", current, marker, expected.getAsLong());
			throw rolledBack(current, expected.getAsLong(), backups, snapshot.onRefused(marker));
		}
	}

	private DatabaseStateException rolledBack(long current, long expected, BackupHint backups, Path keptCopy) {
		return new DatabaseStateException("The database is older than the last time TourGaze ran.\n\n"
				+ "It is at save point " + current + ", but TourGaze already saw save point " + expected + ".\n"
				+ "The database file was set back to an older state, for example after a crash or\n"
				+ "because an old copy was put in its place. TourGaze stopped so that nothing is\n"
				+ "saved on top of the old state.\n\n"
				+ backups.restoreAdvice()
				+ BackupHint.keptCopyNote(keptCopy) + "\n\n"
				+ "Did you restore an older backup on purpose? Then delete\n  " + marker
				+ "\nand start TourGaze again.");
	}

	/**
	 * The database passed every startup check: from here on {@link #advance} may
	 * record save points.
	 */
	void accept() {
		accepted = true;
	}

	/**
	 * Raises the save point, makes it durable, then records it in the marker file —
	 * in this order, so the file never claims more than the disk holds. Failures
	 * are logged, never thrown: the guard must not be the reason TourGaze can't
	 * run. Does nothing before {@link #accept}: beans being torn down after a
	 * refused start must not declare the old state good.
	 */
	public void advance(DataSource dataSource) {
		if (!isEnabled() || !accepted)
			return;
		try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
			int updated = st.executeUpdate("update db_generation set generation = generation + 1, "
					+ "updated_at = current_timestamp where id = 1");
			if (updated == 0)
				st.executeUpdate("insert into db_generation (id, generation, updated_at) "
						+ "values (1, 1, current_timestamp)");
			if (!c.getAutoCommit())
				c.commit();
			long generation = readGeneration(c).orElseThrow();
			st.execute("CHECKPOINT SYNC");
			writeMarker(generation);
			log.debug("[DB] Save point {}", generation);
		} catch (Exception e) {
			log.warn("[DB] Could not record the save point: {}", e.getMessage());
		}
	}

	static OptionalLong readGeneration(Connection c) throws SQLException {
		try (Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("select generation from db_generation where id = 1")) {
			return rs.next() ? OptionalLong.of(rs.getLong(1)) : OptionalLong.empty();
		} catch (SQLException e) {
			// 42S02 / 42S03 / 42S04: table not found (H2 picks one depending on the case)
			if (e.getSQLState() != null && e.getSQLState().startsWith("42S0"))
				return OptionalLong.empty();
			throw e;
		}
	}

	OptionalLong readMarker() {
		if (marker == null || !Files.isRegularFile(marker))
			return OptionalLong.empty();
		try {
			for (String line : Files.readAllLines(marker, StandardCharsets.UTF_8)) {
				String l = line.strip();
				if (l.startsWith("generation="))
					return OptionalLong.of(Long.parseLong(l.substring("generation=".length()).strip()));
			}
		} catch (IOException | NumberFormatException e) {
			log.warn("[DB] Ignoring unreadable {}: {}", marker, e.getMessage());
		}
		return OptionalLong.empty();
	}

	private void writeMarker(long generation) throws IOException {
		String content = """
				# TourGaze: the newest save point of the database next to this file. At every start the
				# database must be at least at this point, otherwise it fell back to an older state.
				# Restored an older backup on purpose? Delete this file and start TourGaze again.
				generation=%d
				updated=%s
				""".formatted(generation, Instant.now().truncatedTo(ChronoUnit.SECONDS));
		Path tmp = marker.resolveSibling(marker.getFileName() + ".tmp");
		Files.writeString(tmp, content, StandardCharsets.UTF_8);
		try {
			Files.move(tmp, marker, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
		} catch (AtomicMoveNotSupportedException e) {
			Files.move(tmp, marker, StandardCopyOption.REPLACE_EXISTING);
		}
	}
}
