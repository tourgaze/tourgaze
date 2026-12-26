/*
 * Copyright (c) 2026 Tourgaze
 * Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
 * See the LICENSE file for full details.
 */
package io.github.tourgaze.config;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Stream;

/**
 * Names of the database snapshots in {@code db-backup/}:
 * {@code tourgaze-db-<type>-<yyyy-MM-dd_HH-mm-ss>.zip}.
 */
public final class BackupFiles {

	/**
	 * Taken at every start, from the file as it was before H2 opened it
	 * ({@link StartupSnapshot}).
	 */
	public static final String STARTUP = "startup";
	/** Taken every night from the running database. */
	public static final String DAILY = "daily";
	/**
	 * The database file a refused start found. Evidence, not something to restore.
	 */
	public static final String INCIDENT = "incident";

	private static final String PREFIX = "tourgaze-db-";
	private static final String SUFFIX = ".zip";
	private static final String STAMP_PATTERN = "yyyy-MM-dd_HH-mm-ss";
	private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern(STAMP_PATTERN);

	private BackupFiles() {
	}

	public static String name(String type, LocalDateTime takenAt) {
		return PREFIX + type + "-" + takenAt.format(STAMP) + SUFFIX;
	}

	/**
	 * The snapshots of one type in {@code dir}, newest first; empty when the folder
	 * doesn't exist.
	 */
	public static List<Path> newestFirst(Path dir, String type) throws IOException {
		if (!Files.isDirectory(dir))
			return List.of();
		try (Stream<Path> files = Files.list(dir)) {
			return files
					.filter(p -> p.getFileName().toString().startsWith(PREFIX + type + "-"))
					.filter(p -> p.getFileName().toString().endsWith(SUFFIX))
					.sorted(Comparator.comparing(BackupFiles::takenAt).reversed())
					.toList();
		}
	}

	/**
	 * When the snapshot was taken, read from the name the app itself wrote. The
	 * file's mtime is only the fallback: a cloud client that re-downloads a backup
	 * rewrites it, and a re-synced copy must not count as made today.
	 */
	public static LocalDateTime takenAt(Path backup) {
		String name = backup.getFileName().toString();
		int end = name.length() - SUFFIX.length();
		int start = end - STAMP_PATTERN.length();
		if (name.endsWith(SUFFIX) && start > 0) {
			try {
				return LocalDateTime.parse(name.substring(start, end), STAMP);
			} catch (DateTimeParseException e) {
				// Renamed by hand — fall through to the file time.
			}
		}
		return LocalDateTime.ofInstant(Instant.ofEpochMilli(backup.toFile().lastModified()), ZoneId.systemDefault());
	}
}
